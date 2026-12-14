import { NextResponse } from 'next/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { ADMIN_EMAILS, ADMIN_LEVELS, JEFES_MOLDES, AUMENTOS_SALARIALES_PLANTAS_EXTRA } from '@/lib/constants/roles'
import { decryptSalario } from '@/lib/crypto/salario'

function normalizar(texto: string): string {
    return texto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
}

// Autorizacion del endpoint: replica exactamente el filtro "permitidosData" que
// ya aplica aumentossalariales/page.tsx del lado del cliente antes de llamar a
// selectEmpleado — mismo criterio (admin, jefe de Moldes, plantas extra, o
// jefe directo por nombre), para no abrir una via distinta de acceso.
export async function GET(request: Request) {
    try {
        const supabase = await createClient()
        const { data: { user } } = await supabase.auth.getUser()
        if (!user?.email) {
            return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
        }

        const { searchParams } = new URL(request.url)
        const empleadoId = Number(searchParams.get('empleadoId'))
        if (!Number.isFinite(empleadoId) || empleadoId <= 0) {
            return NextResponse.json({ error: 'Empleado inválido' }, { status: 400 })
        }

        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
        if (!supabaseUrl || !serviceRoleKey) {
            return NextResponse.json({ error: 'Configuración del servidor incompleta' }, { status: 500 })
        }
        const admin = createAdminClient(supabaseUrl, serviceRoleKey)

        const { data: empleadoActual } = await admin
            .from('empleados')
            .select('nivelCargo, nombreCompleto')
            .eq('correo_electronico', user.email)
            .maybeSingle()

        let nivelCargo: string | undefined = (empleadoActual as any)?.nivelCargo
        let nombre: string | undefined = (empleadoActual as any)?.nombreCompleto

        if (!nivelCargo) {
            const { data: profile } = await admin.from('usuarios').select('rol, nombre').eq('correo', user.email).maybeSingle()
            if (profile) {
                const roleMap: Record<string, string> = {
                    admin: 'Jefe', desarrollador: 'Jefe', jefe: 'Jefe', gerente: 'Gerente',
                    director: 'Director', coordinador: 'Coordinador', analista: 'Analista',
                }
                nivelCargo = roleMap[(profile as any).rol?.toLowerCase()] || (profile as any).rol
                nombre = nombre || (profile as any).nombre
            }
        }

        const { data: objetivo, error: objError } = await admin
            .from('empleados')
            .select('id, jefe, planta, area, activo, salario_enc')
            .eq('id', empleadoId)
            .maybeSingle()
        if (objError) throw objError
        if (!objetivo || !(objetivo as any).activo) {
            return NextResponse.json({ error: 'Empleado no encontrado' }, { status: 404 })
        }
        const emp = objetivo as any

        const isSystemAdmin = ADMIN_EMAILS.includes(user.email) || ADMIN_LEVELS.includes(nivelCargo as any)
        const isMoldesRestricted = JEFES_MOLDES.includes(user.email)
        const plantasExtra = AUMENTOS_SALARIALES_PLANTAS_EXTRA[user.email]

        let autorizado = isSystemAdmin
        if (!autorizado && isMoldesRestricted && (emp.planta === 'Moldes' || emp.area === 'Moldes')) autorizado = true
        if (!autorizado && plantasExtra && (plantasExtra.includes(emp.planta) || plantasExtra.includes(emp.area))) autorizado = true
        if (!autorizado && nombre) {
            const empJefe = normalizar(emp.jefe || '')
            const miNombre = normalizar(nombre)
            if (empJefe.length >= 3 && miNombre.length >= 3 && (empJefe.includes(miNombre) || miNombre.includes(empJefe))) {
                autorizado = true
            }
        }

        if (!autorizado) {
            return NextResponse.json({ error: 'No tienes permisos para ver el salario de este empleado' }, { status: 403 })
        }

        const salario = decryptSalario(emp.salario_enc)
        return NextResponse.json({ salario })
    } catch (err: any) {
        console.error('Error obteniendo salario actual para aumentos salariales:', err)
        return NextResponse.json({ error: err?.message || 'Error inesperado' }, { status: 500 })
    }
}
