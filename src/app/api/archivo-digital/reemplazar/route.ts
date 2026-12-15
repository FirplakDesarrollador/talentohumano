import { NextResponse } from 'next/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { ADMIN_EMAILS, ARCHIVO_DIGITAL_CON_ACCESO } from '@/lib/constants/roles'

const BUCKET = 'archivo-digital'

function sanitizeFilename(name: string) {
    return name.replace(/[^a-zA-Z0-9.\-]+/g, '_')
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
        const id = formData.get('id') as string | null
        const file = formData.get('file') as File | null

        if (!id || !file) {
            return NextResponse.json({ error: 'Faltan datos' }, { status: 400 })
        }

        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
        if (!supabaseUrl || !serviceRoleKey) {
            return NextResponse.json({ error: 'Configuración del servidor incompleta' }, { status: 500 })
        }
        const admin = createAdminClient(supabaseUrl, serviceRoleKey)

        const { data: doc, error: fetchError } = await admin
            .from('archivo_digital_documentos')
            .select('id, storage_path')
            .eq('id', id)
            .single()
        if (fetchError || !doc) {
            return NextResponse.json({ error: 'Archivo no encontrado' }, { status: 404 })
        }

        const oldStoragePath = (doc as any).storage_path as string
        // Mismo directorio (misma subcarpeta), solo cambia el nombre del archivo.
        const dir = oldStoragePath.substring(0, oldStoragePath.lastIndexOf('/'))
        const newStoragePath = `${dir}/${Date.now()}_${sanitizeFilename(file.name)}`

        const bytes = new Uint8Array(await file.arrayBuffer())
        const { error: uploadError } = await admin.storage.from(BUCKET).upload(newStoragePath, bytes, {
            contentType: file.type || undefined,
            upsert: false,
        })
        if (uploadError) {
            return NextResponse.json({ error: uploadError.message }, { status: 500 })
        }

        const { error: updateError } = await admin
            .from('archivo_digital_documentos')
            .update({
                nombre_archivo: file.name,
                storage_path: newStoragePath,
                tamano_bytes: file.size,
            })
            .eq('id', id)
        if (updateError) {
            await admin.storage.from(BUCKET).remove([newStoragePath])
            return NextResponse.json({ error: updateError.message }, { status: 500 })
        }

        const { error: removeOldError } = await admin.storage.from(BUCKET).remove([oldStoragePath])
        if (removeOldError) {
            console.error('Archivo reemplazado pero no se pudo borrar la version anterior del storage:', removeOldError)
        }

        return NextResponse.json({ success: true, nombre_archivo: file.name, tamano_bytes: file.size })
    } catch (err: any) {
        return NextResponse.json({ error: err?.message || 'Error inesperado' }, { status: 500 })
    }
}
