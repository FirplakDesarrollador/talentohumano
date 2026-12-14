import { NextResponse } from 'next/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { ADMIN_EMAILS, ADMIN_EMAILS_SIN_SALARIO, SALARIO_CON_ACCESO } from '@/lib/constants/roles'
import { encryptSalario, decryptSalario } from '@/lib/crypto/salario'

function puedeVerSalario(email: string | null | undefined): boolean {
    if (!email) return false
    return (ADMIN_EMAILS.includes(email) || SALARIO_CON_ACCESO.includes(email)) && !ADMIN_EMAILS_SIN_SALARIO.includes(email)
}

function getAdminClient() {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!supabaseUrl || !serviceRoleKey) {
        throw new Error('Configuración del servidor incompleta')
    }
    return createAdminClient(supabaseUrl, serviceRoleKey)
}

export async function GET(request: Request) {
    try {
        const supabase = await createClient()
        const { data: { user } } = await supabase.auth.getUser()
        if (!puedeVerSalario(user?.email)) {
            return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
        }

        const { searchParams } = new URL(request.url)
        const id = Number(searchParams.get('id'))
        if (!Number.isFinite(id) || id <= 0) {
            return NextResponse.json({ error: 'Empleado inválido' }, { status: 400 })
        }

        const admin = getAdminClient()
        const { data, error } = await admin.from('empleados').select('salario_enc').eq('id', id).maybeSingle()
        if (error) throw error

        const salario = decryptSalario((data as any)?.salario_enc)
        return NextResponse.json({ salario })
    } catch (err: any) {
        console.error('Error obteniendo salario:', err)
        return NextResponse.json({ error: err?.message || 'Error inesperado' }, { status: 500 })
    }
}

export async function PUT(request: Request) {
    try {
        const supabase = await createClient()
        const { data: { user } } = await supabase.auth.getUser()
        if (!puedeVerSalario(user?.email)) {
            return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
        }

        const { id, salario } = await request.json()
        const idNum = Number(id)
        if (!Number.isFinite(idNum) || idNum <= 0) {
            return NextResponse.json({ error: 'Empleado inválido' }, { status: 400 })
        }
        const salarioNum = salario === null || salario === '' || salario === undefined ? null : Number(salario)
        if (salarioNum !== null && !Number.isFinite(salarioNum)) {
            return NextResponse.json({ error: 'Salario inválido' }, { status: 400 })
        }

        const admin = getAdminClient()
        const { error } = await admin.from('empleados').update({ salario_enc: encryptSalario(salarioNum) }).eq('id', idNum)
        if (error) throw error

        return NextResponse.json({ success: true })
    } catch (err: any) {
        console.error('Error guardando salario:', err)
        return NextResponse.json({ error: err?.message || 'Error inesperado' }, { status: 500 })
    }
}
