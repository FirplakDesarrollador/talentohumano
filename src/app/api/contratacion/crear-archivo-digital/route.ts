import { NextResponse } from 'next/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { ADMIN_EMAILS } from '@/lib/constants/roles'
import { pushArchivoDigitalAOneDrive } from '@/lib/archivoDigital/pushToOneDrive'
import { sendTeamsMessage } from '@/lib/teams/sendTeamsMessage'

const BUCKET = 'archivo-digital'
// Encargado de archivar los documentos de toda la empresa: se le avisa por
// Teams cada vez que se crea (por primera vez) la carpeta de un ingreso nuevo.
const NOTIFICAR_NUEVO_INGRESO_A = 'juan.morales@firplak.com'

function formatFecha(fecha: string | null | undefined): string {
    if (!fecha) return 'No especificada'
    const iso = fecha.includes('T') ? fecha : `${fecha}T00:00:00`
    return new Date(iso).toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' })
}

// Best-effort: un fallo notificando por Teams no debe tumbar la creacion del
// archivo digital, que ya quedo guardada en ese punto.
async function notificarNuevoIngreso(datos: {
    nombreCompleto: string
    cedula: number
    cargo?: string | null
    area?: string | null
    telefono?: string | null
    email?: string | null
    direccion?: string | null
    barrio?: string | null
    fecha_nacimiento?: string | null
    lugar_nacimiento?: string | null
    archivosCopiados: number
}) {
    try {
        const direccionCompleta = [datos.direccion, datos.barrio].filter(Boolean).join(' — ')
        await sendTeamsMessage(NOTIFICAR_NUEVO_INGRESO_A, `
            <p><strong>Nuevo ingreso: ${datos.nombreCompleto}</strong></p>
            <p>
                Cédula: <strong>${datos.cedula}</strong><br/>
                Cargo: ${datos.cargo || 'N/A'}<br/>
                Área: ${datos.area || 'N/A'}<br/>
                Teléfono: ${datos.telefono || 'N/A'}<br/>
                Correo: ${datos.email || 'N/A'}<br/>
                Dirección: ${direccionCompleta || 'N/A'}<br/>
                Fecha de nacimiento: ${formatFecha(datos.fecha_nacimiento)}<br/>
                Lugar de nacimiento: ${datos.lugar_nacimiento || 'N/A'}
            </p>
            <p>Se creó su carpeta en Archivo Digital con ${datos.archivosCopiados} documento${datos.archivosCopiados !== 1 ? 's' : ''}.</p>
        `)
    } catch (err) {
        console.error('Error notificando por Teams el nuevo ingreso a Archivo Digital:', err)
    }
}

// Nombres legibles para los "tipo" de BD_Postulacion.Documentos (mas claros
// que el nombre de archivo aleatorio que genera el formulario de postulacion).
const NOMBRES_TIPO: Record<string, string> = {
    BANCO: 'Certificado bancario',
    CEDULA: 'Cedula',
    CESANTIAS: 'Certificado cesantias',
    EPS: 'Certificado EPS',
    HOJA_VIDA: 'Hoja de vida',
    LABORAL: 'Referencia laboral',
    PENSION: 'Certificado pension',
    POLICIA: 'Antecedentes policia',
    PROCURADURIA: 'Antecedentes procuraduria',
    BACHILLER: 'Acta de grado bachiller',
    SUPERIOR: 'Diploma educacion superior',
    MILITAR: 'Libreta militar',
}

function sanitizeFilename(name: string) {
    return name.replace(/[^a-zA-Z0-9.\-]+/g, '_')
}

// Para la KEY de storage (a diferencia de carpeta_origen, que se deja con
// tildes para mostrar): sin acentos, el bucket rechaza esos caracteres en la
// ruta ("InvalidKey").
function sanitizeStorageKey(text: string): string {
    return text
        .normalize('NFD').replace(/[̀-ͯ]/g, '')
        .replace(/[^A-Za-z0-9._-]+/g, '_')
}

function extensionDe(url: string): string {
    const match = url.split('?')[0].match(/\.([a-zA-Z0-9]+)$/)
    return match ? `.${match[1]}` : ''
}

// Varios documentos (p.ej. varios diplomas de educacion superior) pueden
// compartir el mismo tipo/nombre base: se numera para no pisarse entre si
// ni con archivos ya existentes en Archivo Digital.
function nombreUnico(nombreBase: string, extension: string, usados: Set<string>): string {
    let candidato = `${nombreBase}${extension}`
    let i = 2
    while (usados.has(candidato)) {
        candidato = `${nombreBase} (${i})${extension}`
        i++
    }
    return candidato
}

const MIME_POR_EXTENSION: Record<string, string> = {
    '.pdf': 'application/pdf',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.doc': 'application/msword',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
}

// Sin esto, Supabase Storage guarda el archivo con un content-type generico
// (o incorrecto) y el navegador no lo puede previsualizar (texto/PDF corrupto).
function mimeTypeDe(extension: string, contentTypeDelFetch: string | null): string {
    return MIME_POR_EXTENSION[extension.toLowerCase()] || contentTypeDelFetch || 'application/octet-stream'
}

export async function POST(request: Request) {
    try {
        const supabase = await createClient()
        const { data: { user } } = await supabase.auth.getUser()

        if (!user?.email || !ADMIN_EMAILS.map(e => e.toLowerCase()).includes(user.email.toLowerCase())) {
            return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
        }

        const {
            candidatoId, cedula, nombreCompleto,
            cargo, area, telefono, email, direccion, barrio, fecha_nacimiento, lugar_nacimiento,
        } = await request.json()
        const cedulaNum = Number(cedula)
        if (!candidatoId || !Number.isFinite(cedulaNum) || cedulaNum <= 0 || !nombreCompleto) {
            return NextResponse.json({ error: 'Faltan datos del candidato' }, { status: 400 })
        }

        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
        if (!supabaseUrl || !serviceRoleKey) {
            return NextResponse.json({ error: 'Configuración del servidor incompleta' }, { status: 500 })
        }
        const admin = createAdminClient(supabaseUrl, serviceRoleKey)

        const { data: documentos, error: docsError } = await admin
            .rpc('get_postulacion_documentos', { p_candidato_id: candidatoId })
        if (docsError) throw docsError
        if (!documentos || documentos.length === 0) {
            return NextResponse.json({ success: true, archivosCopiados: 0, mensaje: 'El candidato no tiene documentos para copiar' })
        }

        // Usamos el nombre registrado en Empleados (si existe) como fuente de
        // verdad para la carpeta, en vez del nombre que el candidato escribio
        // a mano en la postulacion publica (puede tener errores de tipeo).
        const { data: empleadoExistente } = await admin
            .from('empleados')
            .select('nombreCompleto')
            .eq('id', cedulaNum)
            .maybeSingle()
        const nombreParaCarpeta = empleadoExistente?.nombreCompleto || nombreCompleto
        const carpetaOrigen = nombreParaCarpeta.trim().toUpperCase()
        const nombreCarpetaStorage = sanitizeStorageKey(carpetaOrigen)

        const { data: existentes } = await admin
            .from('archivo_digital_documentos')
            .select('nombre_archivo')
            .eq('categoria', 'ACTIVOS')
            .eq('carpeta_origen', carpetaOrigen)
        const nombresExistentesAntes = new Set((existentes || []).map((r: any) => r.nombre_archivo))
        const nombresReservados = new Set(nombresExistentesAntes)

        let archivosCopiados = 0
        for (const doc of documentos as { tipo: string; url: string }[]) {
            const extension = extensionDe(doc.url)
            const nombreBase = NOMBRES_TIPO[doc.tipo] || doc.tipo
            const nombreSencillo = `${nombreBase}${extension}`
            // El chequeo de "ya copiado" usa siempre el nombre sin numerar: si ya
            // existe alguno para este tipo, asumimos que esta re-ejecucion (idempotente)
            // ya copio este documento antes, aunque haya varios del mismo tipo (ej. diplomas).
            if (nombresExistentesAntes.has(nombreSencillo)) continue // ya se habia copiado antes
            const nombreArchivo = nombreUnico(nombreBase, extension, nombresReservados)
            nombresReservados.add(nombreArchivo)

            const fileRes = await fetch(doc.url)
            if (!fileRes.ok) continue
            const bytes = new Uint8Array(await fileRes.arrayBuffer())
            const contentType = mimeTypeDe(extension, fileRes.headers.get('content-type'))

            const storagePath = `activos/${nombreCarpetaStorage}/Documentos/Documentos/${Date.now()}_${sanitizeFilename(nombreArchivo)}`

            const { error: uploadError } = await admin.storage.from(BUCKET).upload(storagePath, bytes, { upsert: false, contentType })
            if (uploadError) {
                console.error('Error subiendo documento de postulacion a Archivo Digital:', doc.tipo, uploadError)
                continue
            }

            const { data: inserted, error: insertError } = await admin.from('archivo_digital_documentos').insert({
                categoria: 'ACTIVOS',
                carpeta_origen: carpetaOrigen,
                empleado_id: cedulaNum,
                nombre_archivo: nombreArchivo,
                storage_path: storagePath,
                tamano_bytes: bytes.byteLength,
                migrado_at: new Date().toISOString(),
            }).select('id').single()
            if (insertError) {
                console.error('Error guardando fila de documento de postulacion en Archivo Digital:', doc.tipo, insertError)
                await admin.storage.from(BUCKET).remove([storagePath])
                continue
            }
            archivosCopiados++

            await pushArchivoDigitalAOneDrive({
                categoria: 'ACTIVOS',
                carpetaOrigen,
                subcarpeta: 'Documentos',
                nombreArchivo,
                bytes,
                documentoId: inserted?.id,
                contentType,
            })
        }

        // Solo la primera vez que la carpeta queda con archivos (no en los
        // reintentos idempotentes posteriores, ej. el respaldo tras generar
        // el contrato) se avisa del nuevo ingreso.
        if (nombresExistentesAntes.size === 0 && archivosCopiados > 0) {
            await notificarNuevoIngreso({
                nombreCompleto: nombreParaCarpeta,
                cedula: cedulaNum,
                cargo, area, telefono, email, direccion, barrio, fecha_nacimiento, lugar_nacimiento,
                archivosCopiados,
            })
        }

        return NextResponse.json({ success: true, archivosCopiados })
    } catch (err: any) {
        return NextResponse.json({ error: err?.message || 'Error inesperado' }, { status: 500 })
    }
}
