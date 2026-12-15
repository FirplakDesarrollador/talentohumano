'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { NIVELES_CARGO, ADMIN_LEVELS, APPROVER_LEVELS, ADMIN_EMAILS, GESTOR_LEVELS, GESTOR_EXCLUDED_EMAILS, AUMENTOS_SALARIALES_LEVELS, AUSENTISMOS_LEVELS, PROCESOS_DISCIPLINARIOS_LEVELS, PROCESOS_DISCIPLINARIOS_EMAILS, JEFES_MOLDES, ANALISTAS_CON_ACCESO, ARCHIVO_DIGITAL_CON_ACCESO } from '@/lib/constants/roles'
import { resolveUserProfile } from '@/lib/auth/resolveUserProfile'
import { Button } from '@/components/ui/button'
import {
    TrendingUp,
    PiggyBank,
    Umbrella,
    Newspaper,
    Users,
    UserX,
    Handshake,
    Monitor,
    Component,
    LogOut,
    Loader2,
    BookOpen,
    UserPlus,
    Gavel,
    ExternalLink,
    Wallet,
    Stethoscope,
    UserCircle,
    GraduationCap,
    Network,
    Download,
    UserSearch
} from 'lucide-react'
import { toast } from 'sonner'

const EXPORT_INCAPACIDADES_EMAIL = 'analista.sst@firplak.com'
const MOTIVOS_INCAPACIDAD_EXPORT = [
    'incapacidad arl',
    'incapacidad accidente de tránsito',
    'incapacidad enfermedad general'
]

const AREAS_ADMINISTRATIVAS = [
    'Contabilidad', 'Financiera', 'Legal', 'TI', 'Talento y Cultura',
    'Negociacion y compras', 'Mercadeo', 'Servicios', 'Logistica', 'I+D+I', 'Comercial'
]

export default function MenuPage() {
    const [user, setUser] = useState<any>(null)
    const [userLevel, setUserLevel] = useState<string>('')
    const [userName, setUserName] = useState<string>('')
    const [userArea, setUserArea] = useState<string>('')
    const [tienePersonalACargo, setTienePersonalACargo] = useState(false)
    const [loading, setLoading] = useState(true)
    const [isMicrosoftConnected, setIsMicrosoftConnected] = useState(false)
    const router = useRouter()
    const supabase = createClient()

    useEffect(() => {
        const fetchUserData = async () => {
            const { data: { user } } = await supabase.auth.getUser()
            if (user) {
                setUser(user)
                // Check if Microsoft is connected via stored user_metadata token
                if (user.user_metadata?.microsoft_provider_token) {
                    setIsMicrosoftConnected(true)
                }
                
                const profile = await resolveUserProfile(supabase, user.email!)
                setUserLevel(profile.nivelCargo)
                setUserName(profile.nombreCompleto)
                setUserArea(profile.area)
                setTienePersonalACargo(profile.tienePersonalACargo)
            }
            setLoading(false)
        }
        fetchUserData()
    }, [supabase])

    const handleLogout = async () => {
        await supabase.auth.signOut()
        router.push('/login')
        router.refresh()
    }

    // Evita que tenga que loguearse de nuevo en Academia: pide un magic link
    // para su propia sesion (mismo proyecto de Supabase) y abre eso en vez
    // del login. Si algo falla, cae de vuelta al login normal.
    const handleAcademiaClick = async () => {
        try {
            const res = await fetch('/api/academia-sso', { method: 'POST' })
            const json = await res.json()
            if (res.ok && json.url) {
                window.open(json.url, '_blank', 'noopener,noreferrer')
                return
            }
        } catch {
            // sigue al fallback de abajo
        }
        window.open('https://academia-fpk.vercel.app/login', '_blank', 'noopener,noreferrer')
    }

    // Exporta solo incapacidades (ARL, accidente de tránsito, enfermedad general).
    // Hay registros con "incapacidad" en minúscula, por eso se filtra sin distinguir mayúsculas.
    // Se pagina porque Supabase devuelve máximo 1000 filas por consulta.
    const handleExportIncapacidades = async () => {
        const toastId = toast.loading('Generando archivo Excel...')
        try {
            const pageSize = 1000
            const rows: any[] = []
            for (let from = 0; ; from += pageSize) {
                const { data, error } = await supabase
                    .from('ausentismos' as any)
                    .select('*')
                    .ilike('Motivo Ausentismo', '%incapacidad%')
                    .order('FechaInicio', { ascending: false })
                    .order('Id', { ascending: true })
                    .range(from, from + pageSize - 1)
                if (error) throw error
                rows.push(...(data || []))
                if (!data || data.length < pageSize) break
            }

            const filtrados = rows.filter((r: any) =>
                MOTIVOS_INCAPACIDAD_EXPORT.includes(String(r['Motivo Ausentismo'] || '').toLowerCase().trim())
            )

            if (filtrados.length === 0) {
                toast.error('No hay ausentismos para exportar', { id: toastId })
                return
            }

            const XLSX = await import('xlsx')
            const worksheet = XLSX.utils.json_to_sheet(filtrados)
            const workbook = XLSX.utils.book_new()
            XLSX.utils.book_append_sheet(workbook, worksheet, 'Ausentismos')

            const date = new Date().toLocaleDateString('es-CO').replace(/\//g, '-')
            XLSX.writeFile(workbook, `Ausentismos_Incapacidades_${date}.xlsx`)

            toast.success(`Se exportaron ${filtrados.length} ausentismos`, { id: toastId })
        } catch (error: any) {
            console.error('Error exportando ausentismos:', error)
            toast.error('Error al exportar ausentismos: ' + error.message, { id: toastId })
        }
    }

    const normalizedUserEmail = (user?.email || '').toLowerCase().trim()
    const isSystemAdmin = (normalizedUserEmail && ADMIN_EMAILS.map(e => e.toLowerCase()).includes(normalizedUserEmail)) || ADMIN_LEVELS.includes(userLevel as any)
    // An Analista from an administrative area only gets Gestor de Personal if explicitly
    // allow-listed — otherwise they'd see the tile but the page itself only ever shows them
    // their own record, so hide it to match "personal administrativo ve solo Cesantías/
    // Vacaciones/HILU".
    const isUnlistedAdminAreaAnalyst = userLevel === 'Analista' && AREAS_ADMINISTRATIVAS.includes(userArea) && !ANALISTAS_CON_ACCESO.includes(user?.email)

    const menuItems = [
        {
            title: 'Aumentos salariales',
            href: '/aumentossalariales',
            icon: TrendingUp,
            visible: isSystemAdmin || AUMENTOS_SALARIALES_LEVELS.includes(userLevel as any) || JEFES_MOLDES.includes(normalizedUserEmail)
        },
        {
            title: 'Cesantías',
            href: '/cesantias',
            icon: PiggyBank,
            visible: true
        },
        {
            title: 'Vacaciones',
            href: '/vacaciones',
            icon: Umbrella,
            visible: isSystemAdmin || userLevel !== 'Operario'
        },
        {
            title: 'Gestor de personal',
            href: '/gestor-de-personal',
            icon: Users,
            visible: isSystemAdmin || (!GESTOR_EXCLUDED_EMAILS.includes(user?.email) && !isUnlistedAdminAreaAnalyst && (GESTOR_LEVELS.includes(userLevel as any) || JEFES_MOLDES.includes(normalizedUserEmail)))
        },
        {
            title: 'Organigrama',
            href: '/organigrama',
            icon: Network,
            visible: true
        },
        {
            title: 'Ausentismos',
            href: '/ausentismos',
            icon: UserX,
            visible: isSystemAdmin || AUSENTISMOS_LEVELS.includes(userLevel as any) || JEFES_MOLDES.includes(normalizedUserEmail) || tienePersonalACargo
        },
        {
            title: 'Procesos Disciplinarios',
            href: '/procesos-disciplinarios',
            icon: Gavel,
            visible: isSystemAdmin || PROCESOS_DISCIPLINARIOS_LEVELS.includes(userLevel as any) || PROCESOS_DISCIPLINARIOS_EMAILS.includes(user?.email) || tienePersonalACargo
        },
        {
            title: 'HILU',
            href: '/seleccion-hilu',
            icon: Monitor,
            visible: isSystemAdmin || ['Jefe', 'Coordinador', 'Director', 'Gerente', 'Analista', 'Supervisor'].includes(userLevel) || AREAS_ADMINISTRATIVAS.includes(userArea)
        },
        {
            title: 'Desempeño',
            href: '/desempeno',
            icon: Component,
            visible: normalizedUserEmail && ADMIN_EMAILS.map(e => e.toLowerCase()).includes(normalizedUserEmail)
        },
        {
            title: 'Contratación',
            href: '/contratacion',
            icon: UserPlus,
            visible: normalizedUserEmail && (
                ADMIN_EMAILS.map(e => e.toLowerCase()).includes(normalizedUserEmail) ||
                ARCHIVO_DIGITAL_CON_ACCESO.map(e => e.toLowerCase()).includes(normalizedUserEmail)
            )
        },
        {
            title: 'Selección',
            href: '/seleccion',
            icon: UserSearch,
            visible: isSystemAdmin || tienePersonalACargo
        },
        {
            title: 'Academia',
            href: 'https://academia-fpk.vercel.app/login',
            icon: GraduationCap,
            visible: isSystemAdmin,
            external: true,
            sso: true
        }
    ]

    const externalLinks = [
        {
            title: 'Anticipos de nómina FIRPLAK Y JIRO',
            href: 'https://vilulatam.com/',
            icon: Wallet
        },
        {
            title: 'Reporte de incapacidades FIRPLAK Y JIRO',
            href: 'https://incapacidades.azurewebsites.net/',
            icon: Stethoscope
        },
        {
            title: 'Portal personal Firplak (Sigha)',
            href: 'https://Sigha.com.co/se_ogh/control_usuario',
            icon: UserCircle
        },
        {
            title: 'Portal personal Jiro (Sigha)',
            href: 'https://sigha.com.co/se_temporal/control_usuario/',
            icon: UserCircle
        },
        {
            title: 'Portal personal Vinculamos',
            href: 'https://portalempleados.vinculamos.com.co/',
            icon: UserCircle
        }
    ]

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50">
                <Loader2 className="h-8 w-8 text-blue-600 animate-spin" />
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-[#F1F4F8]">
            {/* Custom Top Bar */}
            <header className="bg-white px-8 py-2 flex items-center justify-between shadow-sm sticky top-0 z-50 h-16">
                {/* Logo Section */}
                <div className="flex flex-col">
                    <span className="text-xl font-black text-[#1D3557] tracking-tight">FIRPLAK</span>
                    <span className="text-[10px] text-gray-500 font-medium">App talento humano</span>
                </div>

                {/* Welcome Message */}
                <div className="flex flex-col items-center">
                    <span className="text-sm font-bold text-[#1D3557]">¡Bienvenido!</span>
                    <span className="text-[14px] text-blue-600 font-bold mt-1">
                        {userName || user?.user_metadata?.full_name || 'Usuario'}
                    </span>
                </div>

                <div className="flex items-center gap-3">
                    {normalizedUserEmail === EXPORT_INCAPACIDADES_EMAIL && (
                        <Button
                            onClick={handleExportIncapacidades}
                            className="bg-green-600 hover:bg-green-700 text-white text-xs px-4 h-8 flex items-center gap-2 rounded-md transition-all shadow-sm"
                        >
                            <Download className="h-4 w-4" />
                            <span className="hidden sm:inline">Exportar ausentismos</span>
                        </Button>
                    )}
                    {/* Logout Button */}
                    <Button
                        onClick={handleLogout}
                        className="bg-[#FF5F5F] hover:bg-[#FF4F4F] text-white text-xs px-4 h-8 flex items-center gap-2 rounded-md transition-all shadow-sm"
                    >
                        <LogOut className="h-4 w-4" />
                        <span className="hidden sm:inline">Salir</span>
                    </Button>
                </div>
            </header>

            {/* Main Content */}
            <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
                <div className="flex flex-wrap justify-center gap-6">
                    {menuItems.filter(item => item.visible).map((item) => {
                        const Icon = item.icon
                        const tile = (
                            <div className="w-[150px] h-[100px] bg-white rounded-xl shadow-[0_4px_12px_rgba(0,0,0,0.08)] hover:shadow-[0_8px_24px_rgba(0,0,0,0.12)] hover:-translate-y-1 transition-all duration-300 flex flex-col items-center justify-center gap-3 group border border-transparent hover:border-gray-200">
                                <Icon className="h-10 w-10 text-[#1D3557] group-hover:scale-110 transition-transform duration-300" />
                                <span className="text-[11px] font-bold text-[#457B9D] uppercase text-center px-2">
                                    {item.title}
                                </span>
                            </div>
                        )
                        return item.sso ? (
                            <button key={item.title} type="button" onClick={handleAcademiaClick}>
                                {tile}
                            </button>
                        ) : item.external ? (
                            <a key={item.title} href={item.href} target="_blank" rel="noopener noreferrer">
                                {tile}
                            </a>
                        ) : (
                            <Link key={item.title} href={item.href}>
                                {tile}
                            </Link>
                        )
                    })}
                </div>

                {/* External Links Section */}
                <div className="mt-16 pt-8 border-t border-gray-100">
                    <h3 className="text-center text-[10px] font-black text-gray-400 uppercase tracking-[0.3em] mb-8">
                        Servicios y Enlaces Externos
                    </h3>
                    <div className="flex flex-wrap justify-center gap-6">
                        {externalLinks.map((item) => {
                            const Icon = item.icon
                            return (
                                <a 
                                    key={item.title} 
                                    href={item.href} 
                                    target="_blank" 
                                    rel="noopener noreferrer"
                                    className="group"
                                >
                                    <div className="w-[180px] h-[90px] bg-[#f8fafc] rounded-xl border border-gray-100 hover:border-blue-200 hover:bg-white hover:shadow-lg transition-all duration-300 flex items-center p-4 gap-4">
                                        <div className="bg-white p-2 rounded-lg shadow-sm group-hover:scale-110 transition-transform">
                                            <Icon className="h-6 w-6 text-blue-600" />
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-[10px] font-bold text-[#1D3557] leading-tight">
                                                {item.title}
                                            </span>
                                            <div className="flex items-center gap-1 mt-1">
                                                <span className="text-[8px] text-gray-400 font-medium">Ir al sitio</span>
                                                <ExternalLink className="h-2 w-2 text-gray-400" />
                                            </div>
                                        </div>
                                    </div>
                                </a>
                            )
                        })}
                    </div>
                </div>
            </main>

            <style jsx global>{`
                @import url('https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;900&display=swap');
                body {
                    font-family: 'Montserrat', sans-serif;
                }
            `}</style>
        </div>
    )
}
