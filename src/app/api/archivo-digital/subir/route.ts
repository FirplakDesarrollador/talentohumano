import { NextResponse } from 'next/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { ADMIN_EMAILS, ARCHIVO_DIGITAL_CON_ACCESO } from '@/lib/constants/roles'
import { pushArchivoDigitalAOneDrive } from '@/lib/archivoDigital/pushToOneDrive'

const BUCKET = 'archivo-digital'
const SUBCARPETAS_VALIDAS = ['Contrato', 'Correspondencia', 'Documentos', 'Procesos disciplinarios', 'Soporte Afiliación']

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

export async function POST(request: Request) {
    try {
        const supabase = await createClient()
        const { data: { user } } = await supabase.auth.getUser()

        const emailAutorizado = user?.email && [...ADMIN_EMAILS, ...ARCHIVO_DIGITAL_CON_ACCESO].map(e => e.toLowerCase()).includes(user.email.toLowerCase())
        if (!emailAutorizado) {
            return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
        }

        const formData = await request.formData()
        const file = formData.get('file') as File | null
        const categoria = formData.get('categoria') as string | null
        const carpetaOrigen = formData.get('carpetaOrigen') as string | null
        const subcarpeta = formData.get('subcarpeta') as string | null

        if (!file || !categoria || !carpetaOrigen || !subcarpeta) {
            return NextResponse.json({ error: 'Faltan datos' }, { status: 400 })
        }
        if (!SUBCARPETAS_VALIDAS.includes(subcarpeta)) {
            return NextResponse.json({ error: 'Subcarpeta inválida' }, { status: 400 })
        }

        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
        if (!supabaseUrl || !serviceRoleKey) {
            return NextResponse.json({ error: 'Configuración del servidor incompleta' }, { status: 500 })
        }
        const admin = createAdminClient(supabaseUrl, serviceRoleKey)

        // Se reutiliza el empleado_id que ya tengan los archivos existentes de esta
        // misma carpeta (si hay alguno), en vez de reintentar el matching por nombre.
        const { data: existingDoc } = await admin
            .from('archivo_digital_documentos')
            .select('empleado_id')
            .eq('categoria', categoria)
            .eq('carpeta_origen', carpetaOrigen)
            .not('empleado_id', 'is', null)
            .limit(1)
            .maybeSingle()

        const storagePath = `${categoria.toLowerCase()}/${sanitizeStorageKey(carpetaOrigen)}/Documentos/${sanitizeStorageKey(subcarpeta)}/${Date.now()}_${sanitizeFilename(file.name)}`

        const bytes = new Uint8Array(await file.arrayBuffer())
        const { error: uploadError } = await admin.storage.from(BUCKET).upload(storagePath, bytes, {
            contentType: file.type || undefined,
            upsert: false,
        })
        if (uploadError) {
            return NextResponse.json({ error: uploadError.message }, { status: 500 })
        }

        const { data: inserted, error: insertError } = await admin.from('archivo_digital_documentos').insert({
            categoria,
            carpeta_origen: carpetaOrigen,
            empleado_id: (existingDoc as any)?.empleado_id ?? null,
            nombre_archivo: file.name,
            storage_path: storagePath,
            tamano_bytes: file.size,
            migrado_at: new Date().toISOString(),
        }).select('id').single()
        if (insertError) {
            // El archivo ya quedo en el bucket; se intenta limpiar para no dejarlo huerfano.
            await admin.storage.from(BUCKET).remove([storagePath])
            return NextResponse.json({ error: insertError.message }, { status: 500 })
        }

        // Mientras dure la prueba en paralelo con OneDrive: espeja este archivo alla.
        // Best-effort, nunca bloquea la respuesta si falla.
        await pushArchivoDigitalAOneDrive({
            categoria,
            carpetaOrigen,
            subcarpeta,
            nombreArchivo: file.name,
            bytes,
            contentType: file.type || undefined,
            documentoId: inserted?.id,
        })

        return NextResponse.json({ success: true })
    } catch (err: any) {
        return NextResponse.json({ error: err?.message || 'Error inesperado' }, { status: 500 })
    }
}
