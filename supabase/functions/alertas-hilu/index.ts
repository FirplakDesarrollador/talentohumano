import { createClient } from 'jsr:@supabase/supabase-js@2'

const APP_URL = 'https://talentohumano.vercel.app'
const SENDER_EMAIL = 'analista.desarrollador@firplak.com'
const CC_EMAIL = 'angie.zapata@firplak.com'

const FASE_LABEL: Record<string, string> = {
    H: 'H (día de inducción general)',
    I: 'I (entrenamiento del cargo)',
    L: 'L (ejecuta el cargo con autonomía)',
}

async function getMsToken(tenantId: string, clientId: string, clientSecret: string): Promise<string> {
    const params = new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        scope: 'https://graph.microsoft.com/.default',
        grant_type: 'client_credentials',
    })
    const res = await fetch(`https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
    })
    const data = await res.json()
    if (!res.ok) throw new Error('Error autenticando con Microsoft Graph: ' + JSON.stringify(data))
    return data.access_token
}

async function enviarCorreo(token: string, toEmail: string, ccEmail: string, subject: string, content: string) {
    const emailData = {
        message: {
            subject,
            body: { contentType: 'HTML', content },
            toRecipients: [{ emailAddress: { address: toEmail } }],
            ccRecipients: [{ emailAddress: { address: ccEmail } }],
        },
        saveToSentItems: 'true',
    }
    const res = await fetch(`https://graph.microsoft.com/v1.0/users/${SENDER_EMAIL}/sendMail`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(emailData),
    })
    if (!res.ok) {
        throw new Error('Error enviando correo: ' + (await res.text()))
    }
}

Deno.serve(async (req: Request) => {
    try {
        const supabaseUrl = Deno.env.get('SUPABASE_URL')!
        const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
        const supabase = createClient(supabaseUrl, serviceRoleKey)

        // Esta funcion no requiere JWT de Supabase (verify_jwt=false) porque la invoca
        // pg_cron sin sesion de usuario. Valida un secreto propio guardado en una tabla
        // protegida (mismo patron que sync-personal-con-jefe).
        const cronSecret = req.headers.get('x-cron-secret')
        const { data: secretRow, error: secretError } = await supabase
            .from('edge_function_secrets')
            .select('value')
            .eq('name', 'alertas_hilu_cron')
            .single()
        if (secretError || !secretRow || !cronSecret || cronSecret !== secretRow.value) {
            return new Response(JSON.stringify({ error: 'No autorizado' }), {
                status: 401,
                headers: { 'Content-Type': 'application/json' },
            })
        }

        const { data: pendientes, error: pendError } = await supabase.rpc('get_alertas_hilu_pendientes')
        if (pendError) throw new Error('Error consultando atrasos HILU: ' + pendError.message)

        if (!pendientes || pendientes.length === 0) {
            return new Response(JSON.stringify({ success: true, alertasEnviadas: 0 }), {
                headers: { 'Content-Type': 'application/json' },
            })
        }

        const { data: creds, error: credsError } = await supabase
            .from('ms_graph_app_credentials')
            .select('tenant_id, client_id, client_secret')
            .eq('id', 'default')
            .single()
        if (credsError || !creds) throw new Error('No se encontraron las credenciales de Microsoft Graph')

        const token = await getMsToken(creds.tenant_id, creds.client_id, creds.client_secret)

        const enviadas: string[] = []
        const fallidas: string[] = []

        for (const p of pendientes as any[]) {
            // Resolver el correo del jefe directo por nombre (empleados.jefe es texto libre,
            // mismo patron usado en el resto de la app, ej. cron/alertas-contrato)
            let jefeCorreo: string | null = null
            if (p.jefe_nombre) {
                const { data: jefeData } = await supabase
                    .from('empleados')
                    .select('correo_electronico')
                    .ilike('nombreCompleto', p.jefe_nombre.trim())
                    .limit(1)
                    .maybeSingle()
                jefeCorreo = (jefeData as any)?.correo_electronico?.trim() || null
            }

            if (!jefeCorreo) {
                fallidas.push(`${p.nombre_completo} (sin correo de jefe resuelto: "${p.jefe_nombre}")`)
                continue
            }

            // Se marca primero para no reenviar si el correo falla en un reintento parcial
            // (mismo criterio que cron/alertas-contrato: la fila de control es la fuente de verdad).
            const { error: insertErr } = await supabase.from('alertas_hilu').insert({
                fase: p.fase,
                fase_id: p.fase_id,
                empleado_id: p.empleado_id,
                cargo: p.cargo,
                dias_transcurridos: p.dias_transcurridos,
                tiempo_limite: p.tiempo_limite,
                jefe_nombre: p.jefe_nombre,
                jefe_correo: jefeCorreo,
            })
            if (insertErr) {
                console.error('Error guardando alerta_hilu:', insertErr)
                fallidas.push(p.nombre_completo)
                continue
            }

            const link = `${APP_URL}/entrenamiento/${p.empleado_id}`
            const contenido = `
                <div style="font-family: Arial, sans-serif; color: #333;">
                    <h2>Fase de entrenamiento atrasada: ${p.nombre_completo}</h2>
                    <p><strong>${p.nombre_completo}</strong> (${p.cargo || 'sin cargo registrado'}, ${p.planta || 'sin planta'}) lleva <strong>${p.dias_transcurridos} días</strong> en la fase <strong>${FASE_LABEL[p.fase] || p.fase}</strong> de su entrenamiento HILU, superando el tiempo máximo esperado de <strong>${p.tiempo_limite} días</strong> para su cargo.</p>
                    <p>Por favor revisa y avanza su proceso de entrenamiento.</p>
                    <p><a href="${link}" style="display:inline-block;background:#2563eb;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:bold;">Ver HILU del empleado</a></p>
                    <p style="font-size:12px;color:#888;">Este es un mensaje automático del sistema de Talento Humano.</p>
                </div>
            `

            try {
                await enviarCorreo(token, jefeCorreo, CC_EMAIL, `Fase ${p.fase} atrasada: ${p.nombre_completo}`, contenido)
                enviadas.push(p.nombre_completo)
            } catch (mailErr) {
                console.error('Error enviando correo de alerta HILU:', mailErr)
                fallidas.push(p.nombre_completo)
            }
        }

        return new Response(JSON.stringify({ success: true, alertasEnviadas: enviadas.length, fallidas }), {
            headers: { 'Content-Type': 'application/json' },
        })
    } catch (err) {
        console.error('Error en alertas-hilu:', err)
        return new Response(
            JSON.stringify({ success: false, error: err instanceof Error ? err.message : String(err) }),
            { status: 500, headers: { 'Content-Type': 'application/json' } }
        )
    }
})
