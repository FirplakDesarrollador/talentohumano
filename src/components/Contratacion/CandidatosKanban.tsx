'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Search, Users, Sparkles, X, Check, CreditCard, FileText, Loader2, Phone, Mail, Landmark, RefreshCcw, ArrowRight, Ban, FilePlus2, Briefcase, MapPin, HeartPulse, ShieldCheck, PiggyBank, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { toast } from 'sonner'

interface Documento {
    tipo: string
    url: string
    created_at?: string
}

interface BeneficiarioCaja {
    id: string
    parentesco: string
    nombre_completo: string
    documentos: Documento[] | null
}

const PARENTESCO_LABELS: Record<string, string> = {
    HIJO: 'Hijo/a',
    ESPOSO_A: 'Esposo/a',
    PADRE_MADRE: 'Padre o Madre',
}

interface Candidato {
    id: string
    nombre_completo: string
    cedula: string
    telefono: string
    email: string
    estado: string
    eps: string
    pension: string
    cesantias: string
    banco: string
    cuenta_bancaria: string
    cargo?: string | null
    area?: string | null
    direccion?: string | null
    barrio?: string | null
    fecha_nacimiento?: string | null
    lugar_nacimiento?: string | null
    documentos: Documento[] | null
    beneficiarios?: BeneficiarioCaja[] | null
}

export function CandidatosKanban() {
    const supabase = createClient()
    const [candidates, setCandidates] = useState<Candidato[]>([])
    const [loading, setLoading] = useState(true)
    const [searchTerm, setSearchTerm] = useState('')
    const [selectedCandidate, setSelectedCandidate] = useState<Candidato | null>(null)
    const [updatingId, setUpdatingId] = useState<string | null>(null)
    const [pendingCancel, setPendingCancel] = useState<Candidato | null>(null)
    const [pendingVerificacion, setPendingVerificacion] = useState<Candidato | null>(null)
    const [pendingContrato, setPendingContrato] = useState<Candidato | null>(null)
    const [creandoContrato, setCreandoContrato] = useState(false)
    const [existingCargos, setExistingCargos] = useState<string[]>([])
    const [existingAreas, setExistingAreas] = useState<string[]>([])

    useEffect(() => {
        const fetchHelpers = async () => {
            try {
                const { data: jobs } = await (supabase as any).from('cargos').select('cargo').order('cargo', { ascending: true })
                if (jobs) setExistingCargos(Array.from(new Set((jobs as any[]).map(j => j.cargo).filter(Boolean))).sort() as string[])

                const { data: plantas } = await (supabase as any).from('plantas').select('planta').order('id', { ascending: true })
                if (plantas) setExistingAreas(Array.from(new Set((plantas as any[]).map(p => p.planta).filter(Boolean))) as string[])
            } catch (err) {
                console.error('Error fetching cargos/areas:', err)
            }
        }
        fetchHelpers()
    }, [supabase])

    // Al pasar a "Listos para Contratar", verifica si ya existe un registro
    // en empleados para esa cedula (empleados.id ES la cedula en esta app) y,
    // si no existe, lo crea con lo poco que sabemos del candidato. El resto
    // de campos (cargo, planta, area, nivelCargo...) quedan pendientes para
    // que Talento Humano los complete en Gestor de Personal.
    const ensureEmpleadoExiste = async (candidate: Candidato) => {
        const cedulaNum = Number(candidate.cedula)
        if (!Number.isFinite(cedulaNum) || cedulaNum <= 0) {
            toast.warning('No se pudo vincular con Empleados: la cédula del candidato no es un número válido')
            return
        }

        const { data: existente, error: buscarErr } = await supabase
            .from('empleados')
            .select('id')
            .eq('id', cedulaNum)
            .maybeSingle()

        if (buscarErr) {
            console.error('Error verificando si el empleado ya existe:', buscarErr)
            toast.error('No se pudo verificar si el empleado ya existe')
            return
        }

        if (existente) {
            toast.info('Este candidato ya tiene un registro en Empleados')
            return
        }

        const { error: insertErr } = await (supabase.from('empleados') as any)
            .insert({
                id: cedulaNum,
                nombreCompleto: candidate.nombre_completo,
                correo_electronico: candidate.email || null,
                telefono: candidate.telefono || null,
                empresa: 'Firplak',
                activo: true,
            })

        if (insertErr) {
            console.error('Error creando el empleado:', insertErr)
            toast.error('No se pudo crear el registro en Empleados')
            return
        }

        toast.success('Empleado creado en el maestro de Empleados (completa cargo/planta en Gestor de Personal)')
    }

    // Copia los documentos que el candidato subio en la postulacion (cedula,
    // hoja de vida, EPS, etc.) hacia su carpeta de Archivo Digital, en
    // ACTIVOS/<nombre>/Documentos/Documentos. Es aditivo/idempotente: si se
    // llama dos veces no duplica lo que ya haya copiado.
    const crearArchivoDigital = async (candidate: Candidato) => {
        try {
            const res = await fetch('/api/contratacion/crear-archivo-digital', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    candidatoId: candidate.id,
                    cedula: candidate.cedula,
                    nombreCompleto: candidate.nombre_completo,
                    cargo: candidate.cargo,
                    area: candidate.area,
                    telefono: candidate.telefono,
                    email: candidate.email,
                    direccion: candidate.direccion,
                    barrio: candidate.barrio,
                    fecha_nacimiento: candidate.fecha_nacimiento,
                    lugar_nacimiento: candidate.lugar_nacimiento,
                }),
            })
            const json = await res.json()
            if (!res.ok) throw new Error(json.error || 'No se pudo crear el archivo digital')

            if (json.archivosCopiados > 0) {
                toast.success(`Archivo Digital creado: ${json.archivosCopiados} documento${json.archivosCopiados === 1 ? '' : 's'} copiado${json.archivosCopiados === 1 ? '' : 's'}`)
            }
        } catch (err: any) {
            console.error('Error creando archivo digital:', err)
            toast.warning('No se pudo crear el Archivo Digital automáticamente: ' + (err.message || ''))
        }
    }

    // Saca al candidato de "Listos para Contratar": una vez se genera el
    // contrato (o se marca como practicante), ya no pertenece a ninguna de
    // las 4 columnas del kanban.
    const marcarComoContratado = async (candidate: Candidato) => {
        try {
            const { data, error } = await (supabase.rpc as any)('update_candidate_status', {
                p_candidato_id: candidate.id,
                p_nuevo_estado: 'CONTRATADO',
                p_cargo: null,
                p_area: null,
            })
            if (error) throw error
            if (data && !data.success) throw new Error(data.error)
            await fetchCandidates()
        } catch (err: any) {
            console.error('Error marcando candidato como contratado:', err)
            toast.warning('El contrato se generó, pero no se pudo quitar al candidato de "Listos para Contratar": ' + (err.message || ''))
        }
    }

    const crearContrato = async (candidate: Candidato, datos: {
        tipo: 'INDEFINIDO' | 'TERMINO_FIJO'
        cargo: string
        salario: string
        direccion: string
        barrio: string
        fecha_nacimiento: string
        lugar_nacimiento: string
        funcionesCargo: string
        fechaInicioContrato: string
        fechaFinContrato: string
    }) => {
        setCreandoContrato(true)
        try {
            const res = await fetch('/api/contratacion/crear-contrato', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    empleadoId: candidate.cedula,
                    ...datos,
                }),
            })
            const json = await res.json()
            if (!res.ok) throw new Error(json.error || 'No se pudo crear el contrato')

            const byteChars = atob(json.archivoBase64)
            const byteNumbers = new Array(byteChars.length)
            for (let i = 0; i < byteChars.length; i++) byteNumbers[i] = byteChars.charCodeAt(i)
            const blob = new Blob([new Uint8Array(byteNumbers)], { type: json.contentType })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = json.nombreArchivo
            document.body.appendChild(a)
            a.click()
            a.remove()
            URL.revokeObjectURL(url)

            toast.success(json.fueConvertidoAPdf
                ? 'Contrato generado y guardado en Archivo Digital'
                : 'Contrato generado en Word (no se pudo convertir a PDF) y guardado en Archivo Digital')
            setPendingContrato(null)

            // Respaldo: ya deberia existir desde que paso a APROBADO, pero es
            // idempotente y asi se garantiza que la carpeta con los archivos de
            // la postulacion exista en este punto aunque ese primer intento
            // haya fallado en silencio.
            await crearArchivoDigital(candidate)
            await marcarComoContratado(candidate)
        } catch (err: any) {
            console.error('Error creando contrato:', err)
            toast.error(err.message || 'No se pudo crear el contrato')
        } finally {
            setCreandoContrato(false)
        }
    }

    const handleUpdateEstado = async (candidate: Candidato, nuevoEstado: string, opts?: { cargo?: string; area?: string }) => {
        setUpdatingId(candidate.id)
        try {
            const { data, error } = await (supabase.rpc as any)('update_candidate_status', {
                p_candidato_id: candidate.id,
                p_nuevo_estado: nuevoEstado,
                p_cargo: opts?.cargo || null,
                p_area: opts?.area || null,
            })
            if (error) throw error
            if (data && !data.success) throw new Error(data.error)

            if (nuevoEstado === 'APROBADO') {
                await ensureEmpleadoExiste(candidate)
                await crearArchivoDigital(candidate)
            }

            await fetchCandidates()
            toast.success('Estado actualizado')
        } catch (err: any) {
            console.error('Error updating candidate status:', err)
            toast.error('No se pudo actualizar el estado')
        } finally {
            setUpdatingId(null)
        }
    }

    const fetchCandidates = async () => {
        setLoading(true)
        try {
            const { data, error } = await (supabase.rpc as any)('get_candidates_with_docs')
            if (error) throw error
            setCandidates(data || [])
        } catch (err) {
            console.error('Error fetching candidates:', err)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchCandidates()
    }, [])

    const filteredCandidates = candidates.filter(c =>
        c.nombre_completo?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.cedula?.includes(searchTerm)
    )

    if (loading) {
        return (
            <div className="h-full flex items-center justify-center py-24">
                <Loader2 size={40} className="text-blue-600 animate-spin" />
            </div>
        )
    }

    const columns = [
        { estado: 'NUEVO', label: 'Nuevos Inscritos', dot: 'bg-blue-500' },
        { estado: 'REVISION', label: 'En Verificación', dot: 'bg-amber-500' },
        { estado: 'APROBADO', label: 'Listos para Contratar', dot: 'bg-emerald-500' },
        { estado: 'CANCELADO', label: 'Proceso Cancelado', dot: 'bg-rose-500' },
    ]

    return (
        <div className="h-full flex flex-col animate-in fade-in duration-500">
            <div className="mb-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="relative group w-full sm:w-96">
                    <Search className="absolute left-4 top-3 text-slate-400 group-focus-within:text-blue-600 transition-colors" size={20} />
                    <input
                        type="text"
                        placeholder="Buscar por nombre o cédula..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-12 pr-6 h-12 bg-white border border-slate-200 rounded-2xl text-sm w-full focus:ring-4 focus:ring-blue-100 focus:border-blue-600 text-slate-700 outline-none shadow-sm transition-all font-medium"
                    />
                </div>
                <div className="flex gap-4">
                    <button
                        onClick={fetchCandidates}
                        className="p-3 bg-white border border-slate-200 rounded-xl text-slate-500 hover:bg-slate-50 transition-all shadow-sm"
                        title="Refrescar"
                    >
                        <RefreshCcw size={18} className={loading ? 'animate-spin' : ''} />
                    </button>
                    <div className="bg-blue-600 text-white px-5 py-2.5 rounded-xl font-bold text-sm shadow-lg shadow-blue-100 flex items-center gap-2">
                        <Users size={18} />
                        {candidates.length} Registrados
                    </div>
                </div>
            </div>

            <div className="flex-1 overflow-x-auto pb-6 select-none">
                <div className="flex gap-8 h-full min-w-[1100px]">
                    {columns.map(col => (
                        <div key={col.estado} className="w-[350px] flex-shrink-0 flex flex-col h-full">
                            <div className="flex items-center justify-between mb-5 px-3">
                                <div className="flex items-center gap-2.5">
                                    <span className={`w-2.5 h-2.5 rounded-full ${col.dot}`}></span>
                                    <h2 className="font-bold text-slate-700 tracking-tight">{col.label}</h2>
                                </div>
                                <span className="bg-slate-200/50 text-slate-500 text-[10px] px-2 py-0.5 rounded-md font-black uppercase tracking-widest">
                                    {filteredCandidates.filter(c => c.estado === col.estado).length}
                                </span>
                            </div>
                            <div className="flex-1 bg-slate-100/40 rounded-[24px] p-4 space-y-4 overflow-y-auto border border-slate-200/50">
                                {filteredCandidates.filter(c => c.estado === col.estado).map(candidate => (
                                    <CandidateCard
                                        key={candidate.id}
                                        candidate={candidate}
                                        onClick={() => setSelectedCandidate(candidate)}
                                        updating={updatingId === candidate.id}
                                        onAvanzar={col.estado === 'NUEVO' ? () => setPendingVerificacion(candidate) : undefined}
                                        onAprobar={col.estado === 'REVISION' ? () => handleUpdateEstado(candidate, 'APROBADO') : undefined}
                                        onCancelar={col.estado === 'REVISION' ? () => setPendingCancel(candidate) : undefined}
                                        onCrearContrato={col.estado === 'APROBADO' ? () => setPendingContrato(candidate) : undefined}
                                    />
                                ))}
                                {filteredCandidates.filter(c => c.estado === col.estado).length === 0 && <EmptyColumn />}
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {selectedCandidate && (
                <CandidateDetailModal
                    candidate={selectedCandidate}
                    onClose={() => setSelectedCandidate(null)}
                    onDeleted={() => {
                        setSelectedCandidate(null)
                        fetchCandidates()
                    }}
                />
            )}

            {pendingVerificacion && (
                <VerificacionModal
                    candidate={pendingVerificacion}
                    existingCargos={existingCargos}
                    existingAreas={existingAreas}
                    saving={updatingId === pendingVerificacion.id}
                    onClose={() => setPendingVerificacion(null)}
                    onConfirm={async (cargo, area) => {
                        await handleUpdateEstado(pendingVerificacion, 'REVISION', { cargo, area })
                        setPendingVerificacion(null)
                    }}
                />
            )}

            {pendingContrato && (
                <CrearContratoModal
                    candidate={pendingContrato}
                    existingCargos={existingCargos}
                    saving={creandoContrato}
                    onClose={() => setPendingContrato(null)}
                    onConfirm={(datos) => crearContrato(pendingContrato, datos)}
                    onEsPracticante={async () => {
                        setPendingContrato(null)
                        // Respaldo, igual que en crearContrato: garantiza que la carpeta
                        // de Archivo Digital con los documentos de la postulacion exista.
                        await crearArchivoDigital(pendingContrato)
                        await marcarComoContratado(pendingContrato)
                        toast.success('Listo, Talento Humano gestiona el contrato de practicante directamente')
                    }}
                />
            )}

            <ConfirmDialog
                isOpen={!!pendingCancel}
                variant="danger"
                title="¿Cancelar este proceso?"
                description={pendingCancel ? `Se moverá a "${pendingCancel.nombre_completo}" a Proceso Cancelado.` : ''}
                confirmLabel="Cancelar proceso"
                cancelLabel="Volver"
                onConfirm={() => {
                    if (pendingCancel) handleUpdateEstado(pendingCancel, 'CANCELADO')
                    setPendingCancel(null)
                }}
                onCancel={() => setPendingCancel(null)}
            />
        </div>
    )
}

function CandidateCard({ candidate, onClick, updating, onAvanzar, onAprobar, onCancelar, onCrearContrato }: {
    candidate: Candidato
    onClick: () => void
    updating?: boolean
    onAvanzar?: () => void
    onAprobar?: () => void
    onCancelar?: () => void
    onCrearContrato?: () => void
}) {
    return (
        <div
            onClick={onClick}
            className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 cursor-pointer hover:shadow-xl hover:border-blue-200 hover:-translate-y-1 transition-all group animate-in fade-in zoom-in-95"
        >
            <div className="flex justify-between items-start mb-3">
                <span className="text-[9px] font-black text-blue-600 bg-blue-100/50 px-2 py-1 rounded uppercase tracking-widest">Postulación Online</span>
            </div>
            <h3 className="font-bold text-slate-800 text-base mb-1 group-hover:text-blue-600 transition-colors">{candidate.nombre_completo}</h3>
            <p className="text-xs text-slate-400 font-bold tracking-tight">C.C. {candidate.cedula}</p>

            <div className="mt-4 flex items-center justify-between border-t border-slate-50 pt-4">
                <div className="flex items-center gap-1.5">
                    <div className="w-1.5 h-1.5 rounded-full bg-blue-400"></div>
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-tight">{candidate.documentos?.length || 0} Documentos</span>
                </div>
            </div>

            {(onAvanzar || onAprobar || onCancelar || onCrearContrato) && (
                <div className="mt-4 pt-4 border-t border-slate-50 flex gap-2" onClick={(e) => e.stopPropagation()}>
                    {updating ? (
                        <div className="flex-1 flex items-center justify-center py-2">
                            <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
                        </div>
                    ) : (
                        <>
                            {onAvanzar && (
                                <button
                                    onClick={onAvanzar}
                                    className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-600 rounded-xl text-[10px] font-black uppercase tracking-wide transition-all"
                                >
                                    En Verificación <ArrowRight className="h-3 w-3" />
                                </button>
                            )}
                            {onAprobar && (
                                <button
                                    onClick={onAprobar}
                                    className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 rounded-xl text-[10px] font-black uppercase tracking-wide transition-all"
                                >
                                    Continuar <ArrowRight className="h-3 w-3" />
                                </button>
                            )}
                            {onCancelar && (
                                <button
                                    onClick={onCancelar}
                                    className="flex items-center justify-center gap-1.5 py-2 px-3 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl text-[10px] font-black uppercase tracking-wide transition-all"
                                    title="Cancelar proceso"
                                >
                                    <Ban className="h-3 w-3" />
                                </button>
                            )}
                            {onCrearContrato && (
                                <button
                                    onClick={onCrearContrato}
                                    className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-xl text-[10px] font-black uppercase tracking-wide transition-all"
                                >
                                    Crear Contrato <FilePlus2 className="h-3 w-3" />
                                </button>
                            )}
                        </>
                    )}
                </div>
            )}
        </div>
    )
}

function VerificacionModal({ candidate, existingCargos, existingAreas, saving, onClose, onConfirm }: {
    candidate: Candidato
    existingCargos: string[]
    existingAreas: string[]
    saving: boolean
    onClose: () => void
    onConfirm: (cargo: string, area: string) => void
}) {
    const [cargo, setCargo] = useState(candidate.cargo || '')
    const [area, setArea] = useState(candidate.area || '')
    const canConfirm = cargo.trim() !== '' && area.trim() !== '' && !saving

    return (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/60 backdrop-blur-md p-4 animate-in fade-in duration-300">
            <div className="bg-white rounded-[28px] shadow-2xl w-full max-w-md p-8 animate-in zoom-in-95 duration-300 border border-white">
                <div className="flex justify-between items-start mb-1">
                    <h3 className="font-black text-xl text-slate-800 tracking-tight">Pasar a En Verificación</h3>
                    <button onClick={onClose} className="w-9 h-9 flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-slate-50 rounded-full transition-all">
                        <X size={20} />
                    </button>
                </div>
                <p className="text-sm text-slate-500 font-medium mb-6">{candidate.nombre_completo}</p>

                <div className="space-y-4">
                    <div>
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">Cargo <span className="text-rose-500">*</span></label>
                        <select
                            value={cargo}
                            onChange={(e) => setCargo(e.target.value)}
                            className="w-full h-11 px-4 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none focus:ring-4 focus:ring-blue-100 focus:border-blue-600"
                        >
                            <option value="">Seleccione cargo</option>
                            {existingCargos.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                    </div>

                    <div>
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">Área <span className="text-rose-500">*</span></label>
                        <select
                            value={area}
                            onChange={(e) => setArea(e.target.value)}
                            className="w-full h-11 px-4 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none focus:ring-4 focus:ring-blue-100 focus:border-blue-600"
                        >
                            <option value="">Seleccione área</option>
                            {existingAreas.map(a => <option key={a} value={a}>{a}</option>)}
                        </select>
                    </div>
                </div>

                <div className="mt-8 flex gap-3">
                    <button
                        onClick={onClose}
                        className="flex-1 h-11 rounded-xl border border-slate-200 text-slate-600 font-bold text-sm hover:bg-slate-50 transition-all"
                    >
                        Cancelar
                    </button>
                    <button
                        disabled={!canConfirm}
                        onClick={() => onConfirm(cargo, area)}
                        className="flex-1 h-11 rounded-xl bg-amber-500 text-white font-bold text-sm hover:bg-amber-600 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
                    >
                        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirmar'}
                    </button>
                </div>
            </div>
        </div>
    )
}

function CrearContratoModal({ candidate, existingCargos, saving, onClose, onConfirm, onEsPracticante }: {
    candidate: Candidato
    existingCargos: string[]
    saving: boolean
    onClose: () => void
    onConfirm: (datos: {
        tipo: 'INDEFINIDO' | 'TERMINO_FIJO'
        cargo: string
        salario: string
        direccion: string
        barrio: string
        fecha_nacimiento: string
        lugar_nacimiento: string
        funcionesCargo: string
        fechaInicioContrato: string
        fechaFinContrato: string
    }) => void
    onEsPracticante: () => void
}) {
    const hoyStr = new Date().toISOString().slice(0, 10)
    const sugerirFechaFin = (desde: string) => {
        if (!desde) return ''
        const d = new Date(`${desde}T00:00:00`)
        d.setMonth(d.getMonth() + 3)
        return d.toISOString().slice(0, 10)
    }

    const [step, setStep] = useState<1 | 2>(1)
    const [tipo, setTipo] = useState<'INDEFINIDO' | 'TERMINO_FIJO' | null>(null)
    const [cargo, setCargo] = useState(candidate.cargo || '')
    const [salario, setSalario] = useState('')
    const [direccion, setDireccion] = useState(candidate.direccion || '')
    const [barrio, setBarrio] = useState(candidate.barrio || '')
    const [fechaNacimiento, setFechaNacimiento] = useState(candidate.fecha_nacimiento || '')
    const [lugarNacimiento, setLugarNacimiento] = useState(candidate.lugar_nacimiento || '')
    const [funcionesCargo, setFuncionesCargo] = useState('')
    const [fechaInicioContrato, setFechaInicioContrato] = useState(hoyStr)
    const [fechaFinContrato, setFechaFinContrato] = useState(sugerirFechaFin(hoyStr))

    const canConfirm = cargo.trim() !== '' && Number(salario) > 0 && direccion.trim() !== '' && fechaNacimiento !== '' && lugarNacimiento.trim() !== ''
        && fechaInicioContrato !== '' && (tipo !== 'TERMINO_FIJO' || fechaFinContrato !== '') && !saving

    return (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/60 backdrop-blur-md p-4 animate-in fade-in duration-300">
            <div className="bg-white rounded-[28px] shadow-2xl w-full max-w-md p-8 animate-in zoom-in-95 duration-300 border border-white">
                <div className="flex justify-between items-start mb-1">
                    <h3 className="font-black text-xl text-slate-800 tracking-tight">Crear Contrato</h3>
                    <button onClick={onClose} className="w-9 h-9 flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-slate-50 rounded-full transition-all">
                        <X size={20} />
                    </button>
                </div>
                <p className="text-sm text-slate-500 font-medium mb-6">{candidate.nombre_completo}</p>

                {step === 1 && (
                    <div className="space-y-3">
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">Tipo de contrato</label>
                        <button
                            onClick={() => setTipo('TERMINO_FIJO')}
                            className={`w-full text-left p-4 rounded-xl border-2 transition-all ${tipo === 'TERMINO_FIJO' ? 'border-blue-600 bg-blue-50' : 'border-slate-200 hover:border-slate-300'}`}
                        >
                            <p className="font-bold text-sm text-slate-800">Término Fijo</p>
                            <p className="text-xs text-slate-500">Duración inicial de 3 meses</p>
                        </button>
                        <button
                            onClick={() => setTipo('INDEFINIDO')}
                            className={`w-full text-left p-4 rounded-xl border-2 transition-all ${tipo === 'INDEFINIDO' ? 'border-blue-600 bg-blue-50' : 'border-slate-200 hover:border-slate-300'}`}
                        >
                            <p className="font-bold text-sm text-slate-800">Indefinido</p>
                            <p className="text-xs text-slate-500">Sin fecha de finalización</p>
                        </button>
                        <button
                            onClick={onEsPracticante}
                            className="w-full text-left p-4 rounded-xl border-2 border-dashed border-slate-200 hover:border-slate-300 transition-all"
                        >
                            <p className="font-bold text-sm text-slate-800">Es practicante</p>
                            <p className="text-xs text-slate-500">El contrato lo gestiona Talento Humano directamente, omite este proceso</p>
                        </button>

                        <div className="mt-6 flex gap-3">
                            <button onClick={onClose} className="flex-1 h-11 rounded-xl border border-slate-200 text-slate-600 font-bold text-sm hover:bg-slate-50 transition-all">
                                Cancelar
                            </button>
                            <button
                                disabled={!tipo}
                                onClick={() => setStep(2)}
                                className="flex-1 h-11 rounded-xl bg-blue-600 text-white font-bold text-sm hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                            >
                                Siguiente
                            </button>
                        </div>
                    </div>
                )}

                {step === 2 && (
                    <div className="space-y-4">
                        <div>
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">Cargo <span className="text-rose-500">*</span></label>
                            <input
                                value={cargo}
                                onChange={(e) => setCargo(e.target.value)}
                                placeholder="Escriba el cargo"
                                className="w-full h-11 px-4 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none focus:ring-4 focus:ring-blue-100 focus:border-blue-600"
                            />
                        </div>

                        <div>
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">Salario <span className="text-rose-500">*</span></label>
                            <input
                                type="number"
                                min={1}
                                value={salario}
                                onChange={(e) => setSalario(e.target.value)}
                                placeholder="Ej. 1800000"
                                className="w-full h-11 px-4 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none focus:ring-4 focus:ring-blue-100 focus:border-blue-600"
                            />
                        </div>

                        <div>
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">Dirección <span className="text-rose-500">*</span></label>
                            <input
                                value={direccion}
                                onChange={(e) => setDireccion(e.target.value)}
                                className="w-full h-11 px-4 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none focus:ring-4 focus:ring-blue-100 focus:border-blue-600"
                            />
                        </div>

                        <div>
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">Barrio</label>
                            <input
                                value={barrio}
                                onChange={(e) => setBarrio(e.target.value)}
                                className="w-full h-11 px-4 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none focus:ring-4 focus:ring-blue-100 focus:border-blue-600"
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">Fecha nacimiento <span className="text-rose-500">*</span></label>
                                <input
                                    type="date"
                                    value={fechaNacimiento}
                                    onChange={(e) => setFechaNacimiento(e.target.value)}
                                    className="w-full h-11 px-4 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none focus:ring-4 focus:ring-blue-100 focus:border-blue-600"
                                />
                            </div>
                            <div>
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">Lugar nacimiento <span className="text-rose-500">*</span></label>
                                <input
                                    value={lugarNacimiento}
                                    onChange={(e) => setLugarNacimiento(e.target.value)}
                                    className="w-full h-11 px-4 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none focus:ring-4 focus:ring-blue-100 focus:border-blue-600"
                                />
                            </div>
                        </div>

                        <div className={`grid gap-3 ${tipo === 'TERMINO_FIJO' ? 'grid-cols-2' : 'grid-cols-1'}`}>
                            <div>
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">Fecha inicio contrato <span className="text-rose-500">*</span></label>
                                <input
                                    type="date"
                                    value={fechaInicioContrato}
                                    onChange={(e) => {
                                        setFechaInicioContrato(e.target.value)
                                        if (tipo === 'TERMINO_FIJO') setFechaFinContrato(sugerirFechaFin(e.target.value))
                                    }}
                                    className="w-full h-11 px-4 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none focus:ring-4 focus:ring-blue-100 focus:border-blue-600"
                                />
                            </div>
                            {tipo === 'TERMINO_FIJO' && (
                                <div>
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">Fecha fin contrato <span className="text-rose-500">*</span></label>
                                    <input
                                        type="date"
                                        min={fechaInicioContrato || undefined}
                                        value={fechaFinContrato}
                                        onChange={(e) => setFechaFinContrato(e.target.value)}
                                        className="w-full h-11 px-4 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none focus:ring-4 focus:ring-blue-100 focus:border-blue-600"
                                    />
                                </div>
                            )}
                        </div>

                        <div>
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">Funciones del cargo</label>
                            <textarea
                                value={funcionesCargo}
                                onChange={(e) => setFuncionesCargo(e.target.value)}
                                rows={4}
                                placeholder="Pega aquí las funciones del cargo, una por línea (opcional)"
                                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none focus:ring-4 focus:ring-blue-100 focus:border-blue-600 resize-none"
                            />
                        </div>

                        <div className="mt-6 flex gap-3">
                            <button onClick={() => setStep(1)} disabled={saving} className="flex-1 h-11 rounded-xl border border-slate-200 text-slate-600 font-bold text-sm hover:bg-slate-50 disabled:opacity-40 transition-all">
                                Atrás
                            </button>
                            <button
                                disabled={!canConfirm}
                                onClick={() => tipo && onConfirm({
                                    tipo,
                                    cargo: cargo.trim(),
                                    salario,
                                    direccion,
                                    barrio,
                                    fecha_nacimiento: fechaNacimiento,
                                    lugar_nacimiento: lugarNacimiento,
                                    funcionesCargo,
                                    fechaInicioContrato,
                                    fechaFinContrato: tipo === 'TERMINO_FIJO' ? fechaFinContrato : '',
                                })}
                                className="flex-1 h-11 rounded-xl bg-blue-600 text-white font-bold text-sm hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
                            >
                                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Generar contrato'}
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}

function EmptyColumn() {
    return (
        <div className="bg-white/50 border-2 border-dashed border-slate-200 p-8 rounded-2xl text-center flex flex-col items-center justify-center opacity-40">
            <Sparkles size={24} className="text-slate-300 mb-2" />
            <h3 className="font-bold text-slate-400 text-xs tracking-tight">Sin candidatos en esta etapa</h3>
        </div>
    )
}

function CandidateDetailModal({ candidate, onClose, onDeleted }: { candidate: Candidato; onClose: () => void; onDeleted: () => void }) {
    const [confirmarEliminar, setConfirmarEliminar] = useState(false)
    const [eliminando, setEliminando] = useState(false)

    const handleEliminar = async () => {
        setEliminando(true)
        try {
            const res = await fetch('/api/contratacion/eliminar-postulado', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ candidatoId: candidate.id }),
            })
            const json = await res.json()
            if (!res.ok) throw new Error(json.error || 'No se pudo eliminar el postulado')

            toast.success('Postulado eliminado correctamente')
            onDeleted()
        } catch (err: any) {
            console.error('Error eliminando postulado:', err)
            toast.error(err.message || 'No se pudo eliminar el postulado')
        } finally {
            setEliminando(false)
            setConfirmarEliminar(false)
        }
    }

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-md p-4 animate-in fade-in duration-300">
            <div className="bg-white rounded-[32px] shadow-2xl w-full max-w-5xl max-h-[90vh] flex overflow-hidden animate-in zoom-in-95 duration-300 border border-white">
                <div className="w-80 bg-slate-50/50 p-10 border-r border-slate-100 flex flex-col overflow-y-auto">
                    <div className="mb-10 text-center">
                        <div className="w-24 h-24 bg-gradient-to-tr from-blue-600 to-indigo-600 rounded-[2rem] flex items-center justify-center text-white font-black text-3xl mx-auto mb-6 shadow-xl shadow-blue-100 border-4 border-white">
                            {candidate.nombre_completo?.substring(0, 2).toUpperCase()}
                        </div>
                        <h2 className="text-xl font-black text-slate-800 tracking-tight leading-tight">{candidate.nombre_completo}</h2>
                        <div className="mt-4 px-3 py-1 bg-green-50 text-green-600 rounded-full text-[10px] font-black uppercase tracking-widest inline-block border border-green-100">
                            Expediente Electrónico
                        </div>
                    </div>

                    <div className="space-y-8 flex-1">
                        <div className="space-y-4">
                            <DetailItem icon={CreditCard} label="Documento" value={candidate.cedula} />
                            <DetailItem icon={Phone} label="Teléfono" value={candidate.telefono} />
                            <DetailItem icon={Mail} label="Correo" value={candidate.email} />
                            <DetailItem icon={Briefcase} label="Cargo" value={candidate.cargo || 'N/A'} />
                            <DetailItem icon={MapPin} label="Área / Planta" value={candidate.area || 'N/A'} />
                            <DetailItem icon={HeartPulse} label="EPS" value={candidate.eps || 'N/A'} />
                            <DetailItem icon={ShieldCheck} label="Pensión" value={candidate.pension || 'N/A'} />
                            <DetailItem icon={PiggyBank} label="Cesantías" value={candidate.cesantias || 'N/A'} />
                            <DetailItem icon={Landmark} label="Cuenta Banco" value={`${candidate.banco || 'N/A'} - ${candidate.cuenta_bancaria || 'No Registra'}`} />
                            {candidate.direccion && <DetailItem icon={MapPin} label="Dirección" value={candidate.direccion} />}
                            {candidate.barrio && <DetailItem icon={MapPin} label="Barrio" value={candidate.barrio} />}
                            {candidate.fecha_nacimiento && <DetailItem icon={Check} label="Fecha nacimiento" value={candidate.fecha_nacimiento} />}
                            {candidate.lugar_nacimiento && <DetailItem icon={MapPin} label="Lugar nacimiento" value={candidate.lugar_nacimiento} />}
                        </div>

                        <div className="pt-8 border-t border-slate-200">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-3">Política de Datos</label>
                            <div className="bg-emerald-50 text-emerald-700 text-[10px] font-bold p-3 rounded-2xl border border-emerald-100 flex items-center gap-2">
                                <Check size={14} /> Consentimiento Firmado Digitalmente
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={() => setConfirmarEliminar(true)}
                            className="mt-6 w-full h-11 rounded-xl border border-red-200 text-red-500 hover:bg-red-50 hover:text-red-600 transition-all text-xs font-bold uppercase tracking-widest flex items-center justify-center gap-2"
                        >
                            <Trash2 size={16} /> Eliminar postulado
                        </button>
                    </div>
                </div>

                <div className="flex-1 p-10 flex flex-col bg-white overflow-hidden relative">
                    <div className="flex justify-between items-center mb-8">
                        <div className="flex items-center gap-3">
                            <FileText size={24} className="text-blue-600" />
                            <h3 className="font-extrabold text-2xl text-slate-800 tracking-tighter">Documentación Cargada</h3>
                        </div>
                        <button onClick={onClose} className="w-10 h-10 flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-slate-50 rounded-full transition-all">
                            <X size={24} />
                        </button>
                    </div>

                    <div className="flex-1 overflow-y-auto space-y-4 pr-3">
                        {candidate.documentos?.map((doc, idx) => (
                            <div key={idx} className="group border-2 border-slate-50 rounded-[20px] p-6 hover:bg-slate-50 hover:border-blue-100 transition-all flex justify-between items-center bg-white shadow-sm hover:shadow-lg">
                                <div className="flex items-center gap-5">
                                    <div className="bg-blue-50 p-4 rounded-2xl text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-all shadow-sm">
                                        <FileText size={24} />
                                    </div>
                                    <div>
                                        <h4 className="font-black text-slate-800 text-sm tracking-tight">{doc.tipo.replace(/_/g, ' ')}</h4>
                                        {doc.created_at && (
                                            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Cargado el {new Date(doc.created_at).toLocaleDateString()}</p>
                                        )}
                                    </div>
                                </div>
                                <a
                                    href={doc.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="flex items-center gap-2 px-5 py-2.5 bg-slate-900 text-white rounded-xl text-xs font-black uppercase tracking-wider hover:bg-blue-600 transition-all shadow-lg active:scale-95"
                                >
                                    Ver Original
                                </a>
                            </div>
                        ))}
                        {(!candidate.documentos || candidate.documentos.length === 0) && (!candidate.beneficiarios || candidate.beneficiarios.length === 0) && (
                            <div className="h-full flex flex-col items-center justify-center text-slate-300 opacity-50 py-20">
                                <FileText size={48} className="mb-4" />
                                <p className="font-bold">No hay documentos cargados</p>
                            </div>
                        )}

                        {candidate.beneficiarios && candidate.beneficiarios.length > 0 && (
                            <div className="pt-4">
                                <div className="flex items-center gap-2 mb-4">
                                    <Users size={20} className="text-blue-600" />
                                    <h4 className="font-extrabold text-lg text-slate-800 tracking-tight">Afiliación Caja de Compensación</h4>
                                </div>
                                <div className="space-y-4">
                                    {candidate.beneficiarios.map((b) => (
                                        <div key={b.id} className="border-2 border-slate-50 rounded-[20px] p-5 bg-slate-50/50">
                                            <div className="flex items-center gap-2 mb-3">
                                                <span className="text-[10px] font-black bg-blue-100 text-blue-600 px-2 py-0.5 rounded uppercase tracking-widest">
                                                    {PARENTESCO_LABELS[b.parentesco] || b.parentesco}
                                                </span>
                                                <h5 className="font-black text-slate-800 text-sm">{b.nombre_completo}</h5>
                                            </div>
                                            <div className="space-y-2">
                                                {b.documentos?.map((doc, idx) => (
                                                    <div key={idx} className="flex items-center justify-between gap-3 bg-white rounded-xl px-4 py-2.5 border border-slate-100">
                                                        <span className="text-xs font-bold text-slate-600">{doc.tipo.replace(/_/g, ' ')}</span>
                                                        <a
                                                            href={doc.url}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="text-[10px] font-black uppercase text-blue-600 hover:text-blue-800"
                                                        >
                                                            Ver Original
                                                        </a>
                                                    </div>
                                                ))}
                                                {(!b.documentos || b.documentos.length === 0) && (
                                                    <p className="text-xs text-slate-400 font-medium">Sin documentos cargados</p>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <ConfirmDialog
                isOpen={confirmarEliminar}
                variant="danger"
                title="¿Eliminar este postulado?"
                description={`Se eliminará a "${candidate.nombre_completo}" y todos sus documentos de forma permanente. Esta acción no se puede deshacer.`}
                confirmLabel={eliminando ? 'Eliminando...' : 'Eliminar'}
                cancelLabel="Cancelar"
                onConfirm={handleEliminar}
                onCancel={() => { if (!eliminando) setConfirmarEliminar(false) }}
            />
        </div>
    )
}

function DetailItem({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
    return (
        <div className="flex gap-4 items-start">
            <div className="p-2.5 bg-white rounded-xl text-slate-400 shadow-sm border border-slate-100">
                <Icon size={18} />
            </div>
            <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-0.5">{label}</label>
                <p className="text-sm font-bold text-slate-800 break-all">{value}</p>
            </div>
        </div>
    )
}
