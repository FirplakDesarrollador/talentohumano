'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
    Search,
    Loader2,
    FileText,
    Folder,
    ExternalLink,
    RefreshCcw,
    HardDrive,
    ChevronDown,
    ChevronRight,
    UploadCloud,
    Trash2,
    Cloud,
    Pencil,
    Printer,
    X,
} from 'lucide-react'
import { toast } from 'sonner'
import { SubirArchivoModal } from './SubirArchivoModal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'

interface Documento {
    id: number
    categoria: string
    carpeta_origen: string | null
    empleado_id: number | null
    nombre_archivo: string
    storage_path: string
    tamano_bytes: number | null
}

interface CarpetaResumen {
    carpeta: string
    cantidad: number
}

const CATEGORIAS = [
    { value: 'ACTIVOS', label: 'Activos' },
    { value: 'RETIRADOS', label: 'Retirados' },
    { value: 'TERCEROS', label: 'Terceros' },
    { value: 'DOCUMENTOS_VARIOS', label: 'Documentos Varios' },
    { value: 'MINUTAS', label: 'Minutas' },
    { value: 'INCAPACIDADES', label: 'Incapacidades' },
    { value: 'DOTACION', label: 'Dotación' },
    { value: 'CONTRATACIONES_INSTALADORES_2025', label: 'Contrataciones Instaladores' },
    { value: 'RAIZ', label: 'Otros' },
]

function formatSize(bytes: number | null) {
    if (!bytes) return '—'
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

// Busca por palabras sueltas (sin importar el orden ni si hay nombres
// intermedios), asi "Alba Ospina" encuentra "Alba Lucia Ospina Guerra".
function normalize(s: string) {
    return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

const SUBCARPETAS_ORDEN = ['Contrato', 'Correspondencia', 'Procesos disciplinarios', 'Soporte Afiliación', 'Documentos'] as const

// El storage_path conserva la ruta original de OneDrive al migrar (ej.
// "activos/NOMBRE/Documentos/Contrato/archivo.pdf"), asi que la subcarpeta
// se puede derivar sin tocar la base de datos. Los nombres de carpeta se
// digitaron a mano en el origen (con variaciones/typos), por eso se busca
// por palabra clave en vez de exigir un segmento exacto; lo que no calza
// en ninguna palabra clave cae en "Documentos".
function classifySubcarpeta(storagePath: string): (typeof SUBCARPETAS_ORDEN)[number] {
    const path = normalize(storagePath)
    if (path.includes('disciplin')) return 'Procesos disciplinarios'
    if (path.includes('correspond')) return 'Correspondencia'
    if (path.includes('contrato')) return 'Contrato'
    if (path.includes('afiliac')) return 'Soporte Afiliación'
    return 'Documentos'
}

interface ArchivoDigitalTabProps {
    initialBusqueda?: string
    initialCategoria?: string | null
}

export function ArchivoDigitalTab({ initialBusqueda, initialCategoria }: ArchivoDigitalTabProps) {
    const supabase = createClient()
    const [categoria, setCategoria] = useState(initialCategoria || 'ACTIVOS')
    const [busqueda, setBusqueda] = useState(initialBusqueda || '')
    const [openingId, setOpeningId] = useState<number | null>(null)

    // Solo se carga el RESUMEN por carpeta (liviano) al elegir una categoria.
    // Los archivos de cada carpeta se traen solo cuando el usuario la abre.
    const [folders, setFolders] = useState<CarpetaResumen[]>([])
    const [loadingFolders, setLoadingFolders] = useState(true)
    const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set())
    const [filesByFolder, setFilesByFolder] = useState<Record<string, Documento[]>>({})
    const [loadingFiles, setLoadingFiles] = useState<Set<string>>(new Set())
    // Clave "carpeta::subcarpeta" — cada subcarpeta (Contrato, Correspondencia, etc.)
    // se despliega por separado, con clic, igual que la carpeta del empleado.
    const [expandedSubcarpetas, setExpandedSubcarpetas] = useState<Set<string>>(new Set())
    const [uploadCarpeta, setUploadCarpeta] = useState<string | null>(null)
    const [docPorEliminar, setDocPorEliminar] = useState<{ doc: Documento; carpeta: string } | null>(null)
    const [eliminando, setEliminando] = useState(false)
    const [syncing, setSyncing] = useState(false)
    const [replaceTarget, setReplaceTarget] = useState<{ doc: Documento; carpeta: string } | null>(null)
    const [replacingId, setReplacingId] = useState<number | null>(null)
    const replaceInputRef = useRef<HTMLInputElement>(null)
    // Archivos marcados para imprimir juntos (sobrevive a colapsar/expandir
    // carpetas, por eso se guarda el Documento completo y no solo el id).
    const [selected, setSelected] = useState<Map<number, Documento>>(new Map())
    const [printing, setPrinting] = useState(false)

    // Si el padre cambia el filtro (ej. "Ver en Archivo Digital" desde un
    // empleado especifico), sincroniza categoria/busqueda con lo nuevo.
    useEffect(() => {
        if (initialCategoria) setCategoria(initialCategoria)
        if (initialBusqueda !== undefined) setBusqueda(initialBusqueda)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [initialBusqueda, initialCategoria])

    const fetchFolders = async () => {
        setLoadingFolders(true)
        setFilesByFolder({})
        setExpandedFolders(new Set())
        try {
            const { data, error } = await (supabase.rpc as any)('get_archivo_digital_resumen', { p_categoria: categoria })
            if (error) throw error
            setFolders((data || []).map((r: any) => ({ carpeta: r.carpeta_origen, cantidad: Number(r.cantidad) })))
        } catch (error) {
            console.error('Error fetching archivo digital folders:', error)
        } finally {
            setLoadingFolders(false)
        }
    }

    useEffect(() => {
        fetchFolders()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [categoria])

    const fetchFolderFiles = async (carpeta: string) => {
        setLoadingFiles(prev => new Set(prev).add(carpeta))
        try {
            let query = supabase
                .from('archivo_digital_documentos')
                .select('id, categoria, carpeta_origen, empleado_id, nombre_archivo, storage_path, tamano_bytes')
                .eq('categoria', categoria)

            query = carpeta === 'Sin carpeta' ? query.is('carpeta_origen', null) : query.eq('carpeta_origen', carpeta)

            const { data, error } = await (query as any).order('nombre_archivo', { ascending: true })
            if (error) throw error
            setFilesByFolder(prev => ({ ...prev, [carpeta]: data || [] }))
        } catch (error) {
            console.error('Error fetching folder files:', error)
        } finally {
            setLoadingFiles(prev => {
                const next = new Set(prev)
                next.delete(carpeta)
                return next
            })
        }
    }

    const toggleFolder = (carpeta: string) => {
        setExpandedFolders(prev => {
            const next = new Set(prev)
            if (next.has(carpeta)) next.delete(carpeta)
            else next.add(carpeta)
            return next
        })
        if (!filesByFolder[carpeta]) {
            fetchFolderFiles(carpeta)
        }
    }

    const toggleSubcarpeta = (carpeta: string, sub: string) => {
        const key = `${carpeta}::${sub}`
        setExpandedSubcarpetas(prev => {
            const next = new Set(prev)
            if (next.has(key)) next.delete(key)
            else next.add(key)
            return next
        })
    }

    // Tras subir un archivo: refresca esa carpeta (y su contador) sin colapsar
    // ni recargar todo lo demas que el usuario ya tenia abierto.
    const handleFileUploaded = (carpeta: string) => {
        fetchFolderFiles(carpeta)
        setFolders(prev => prev.map(f => f.carpeta === carpeta ? { ...f, cantidad: f.cantidad + 1 } : f))
    }

    const handleConfirmDelete = async () => {
        if (!docPorEliminar) return
        const { doc, carpeta } = docPorEliminar
        setEliminando(true)
        try {
            const res = await fetch('/api/archivo-digital/eliminar', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: doc.id }),
            })
            const json = await res.json()
            if (!res.ok) throw new Error(json.error || 'No se pudo eliminar el archivo')

            setFilesByFolder(prev => ({
                ...prev,
                [carpeta]: (prev[carpeta] || []).filter(d => d.id !== doc.id),
            }))
            setFolders(prev => prev.map(f => f.carpeta === carpeta ? { ...f, cantidad: Math.max(0, f.cantidad - 1) } : f))
            toast.success('Archivo eliminado correctamente')
            setDocPorEliminar(null)
        } catch (error: any) {
            toast.error(error.message || 'Error al eliminar el archivo')
        } finally {
            setEliminando(false)
        }
    }

    const triggerReplace = (doc: Documento, carpeta: string) => {
        setReplaceTarget({ doc, carpeta })
        replaceInputRef.current?.click()
    }

    const handleReplaceFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        const target = replaceTarget
        e.target.value = ''
        if (!file || !target) return

        const { doc, carpeta } = target
        setReplacingId(doc.id)
        try {
            const formData = new FormData()
            formData.append('id', String(doc.id))
            formData.append('file', file)

            const res = await fetch('/api/archivo-digital/reemplazar', { method: 'POST', body: formData })
            const json = await res.json()
            if (!res.ok) throw new Error(json.error || 'No se pudo reemplazar el archivo')

            setFilesByFolder(prev => ({
                ...prev,
                [carpeta]: (prev[carpeta] || []).map(d => d.id === doc.id
                    ? { ...d, nombre_archivo: json.nombre_archivo, tamano_bytes: json.tamano_bytes }
                    : d),
            }))
            toast.success('Archivo reemplazado correctamente')
        } catch (error: any) {
            toast.error(error.message || 'Error al reemplazar el archivo')
        } finally {
            setReplacingId(null)
            setReplaceTarget(null)
        }
    }

    const filteredFolders = useMemo(() => {
        if (!busqueda.trim()) return folders
        const tokens = normalize(busqueda).trim().split(/\s+/)
        return folders.filter(f => {
            const haystack = normalize(f.carpeta)
            return tokens.every(t => haystack.includes(t))
        })
    }, [folders, busqueda])

    // Si venimos de "Ver en Archivo Digital" de un empleado especifico,
    // abre directamente su carpeta en vez de dejar todo colapsado.
    useEffect(() => {
        if (!initialBusqueda || folders.length === 0) return
        const tokens = normalize(initialBusqueda).trim().split(/\s+/)
        const match = folders.find(f => tokens.every(t => normalize(f.carpeta).includes(t)))
        if (match) {
            setExpandedFolders(new Set([match.carpeta]))
            if (!filesByFolder[match.carpeta]) fetchFolderFiles(match.carpeta)
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [initialBusqueda, folders])

    // Trae a la app los archivos que falten desde el OneDrive de Archivo Digital
    // (ARCHIVO DIGITAL/1.ACTIVOS y 2.RETIRADOS). La Edge Function se autoencadena
    // sola en el servidor (EdgeRuntime.waitUntil); aqui solo se dispara el primer
    // arranque/reanudacion y se consulta el progreso cada 8s hasta que termine.
    const handleSync = async () => {
        setSyncing(true)
        const startedAt = new Date().toISOString()
        try {
            const { data, error }: { data: any; error: any } = await supabase.functions.invoke('sync-archivo-digital', { body: {} })

            if (error) {
                let detail = error.message
                try {
                    const body = await error.context?.clone().json()
                    detail = body?.error || detail
                } catch {
                    try {
                        const text = await error.context?.clone().text()
                        if (text) detail = text
                    } catch { /* keep generic message */ }
                }
                throw new Error(detail)
            }
            if (data && data.success === false) {
                throw new Error(data.error || 'Fallo interno')
            }

            let erroredMessage: string | null = null
            await new Promise<void>((resolve) => {
                const poll = setInterval(async () => {
                    const { data: log } = await (supabase
                        .from('archivo_digital_sync_log') as any)
                        .select('status, error_message')
                        .order('id', { ascending: false })
                        .limit(1)
                        .maybeSingle()

                    if (!log || log.status !== 'running') {
                        if (log?.status === 'error') erroredMessage = log.error_message || 'Error en la sincronización'
                        clearInterval(poll)
                        resolve()
                    }
                }, 8000)
            })

            if (erroredMessage) throw new Error(erroredMessage)

            // El conteo interno de la Edge Function se reinicia en cada invocacion
            // encadenada (no es acumulativo), asi que el total real de archivos
            // nuevos se calcula aqui comparando contra el inicio de esta corrida.
            const { count } = await supabase
                .from('archivo_digital_documentos')
                .select('*', { count: 'exact', head: true })
                .gte('migrado_at', startedAt)

            toast.success(`Sincronización completa: ${count ?? 0} archivo${count === 1 ? '' : 's'} nuevo${count === 1 ? '' : 's'} desde OneDrive`)
            fetchFolders()
        } catch (error: any) {
            console.error('Error sincronizando Archivo Digital:', error)
            toast.error(error.message || 'No se pudo sincronizar con OneDrive')
        } finally {
            setSyncing(false)
        }
    }

    const handleOpen = async (doc: Documento) => {
        setOpeningId(doc.id)
        try {
            const { data, error } = await supabase.storage
                .from('archivo-digital')
                .createSignedUrl(doc.storage_path, 60 * 5)

            if (error) throw error
            window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
        } catch (error) {
            console.error('Error generando link:', error)
            alert('No se pudo abrir el archivo')
        } finally {
            setOpeningId(null)
        }
    }

    const toggleSelect = (doc: Documento) => {
        setSelected(prev => {
            const next = new Map(prev)
            if (next.has(doc.id)) next.delete(doc.id)
            else next.set(doc.id, doc)
            return next
        })
    }

    // Combina los archivos marcados en un solo PDF (los PDF se copian pagina
    // por pagina, las imagenes se insertan como una pagina) y dispara el
    // dialogo de impresion nativo del navegador para ese PDF combinado, via
    // un iframe oculto. Formatos que no son PDF/imagen (docx, xlsx, etc.) no
    // se pueden combinar asi, se omiten y se avisa cuales quedaron afuera.
    const handlePrintSelected = async () => {
        if (selected.size === 0) return
        setPrinting(true)
        try {
            const { PDFDocument } = await import('pdf-lib')
            const merged = await PDFDocument.create()
            const omitidos: string[] = []

            for (const doc of Array.from(selected.values())) {
                try {
                    const { data: signed, error: signError } = await supabase.storage
                        .from('archivo-digital')
                        .createSignedUrl(doc.storage_path, 60 * 5)
                    if (signError || !signed) { omitidos.push(doc.nombre_archivo); continue }

                    const res = await fetch(signed.signedUrl)
                    if (!res.ok) { omitidos.push(doc.nombre_archivo); continue }
                    const bytes = await res.arrayBuffer()
                    const ext = doc.nombre_archivo.split('.').pop()?.toLowerCase() || ''

                    if (ext === 'pdf') {
                        const src = await PDFDocument.load(bytes, { ignoreEncryption: true })
                        const pages = await merged.copyPages(src, src.getPageIndices())
                        pages.forEach(p => merged.addPage(p))
                    } else if (ext === 'jpg' || ext === 'jpeg' || ext === 'jfif') {
                        const img = await merged.embedJpg(bytes)
                        const page = merged.addPage([img.width, img.height])
                        page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height })
                    } else if (ext === 'png') {
                        const img = await merged.embedPng(bytes)
                        const page = merged.addPage([img.width, img.height])
                        page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height })
                    } else {
                        omitidos.push(doc.nombre_archivo)
                    }
                } catch (err) {
                    console.error('Error preparando archivo para imprimir:', doc.nombre_archivo, err)
                    omitidos.push(doc.nombre_archivo)
                }
            }

            if (merged.getPageCount() === 0) {
                toast.error('Ninguno de los archivos seleccionados se pudo preparar para imprimir')
                return
            }

            const mergedBytes = await merged.save()
            const blob = new Blob([mergedBytes as BlobPart], { type: 'application/pdf' })
            const url = URL.createObjectURL(blob)

            const iframe = document.createElement('iframe')
            iframe.style.position = 'fixed'
            iframe.style.right = '0'
            iframe.style.bottom = '0'
            iframe.style.width = '0'
            iframe.style.height = '0'
            iframe.style.border = '0'
            iframe.onload = () => {
                iframe.contentWindow?.focus()
                iframe.contentWindow?.print()
            }
            iframe.src = url
            document.body.appendChild(iframe)

            if (omitidos.length > 0) {
                toast.warning(`${omitidos.length} archivo${omitidos.length !== 1 ? 's' : ''} no se pudo incluir (formato no compatible): ${omitidos.join(', ')}`)
            }
        } catch (error: any) {
            console.error('Error preparando impresión combinada:', error)
            toast.error(error.message || 'No se pudo preparar la impresión')
        } finally {
            setPrinting(false)
        }
    }

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            <div className="flex flex-wrap gap-2">
                {CATEGORIAS.map(c => (
                    <button
                        key={c.value}
                        onClick={() => setCategoria(c.value)}
                        className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wide transition-all ${categoria === c.value
                                ? 'bg-blue-600 text-white shadow-sm'
                                : 'bg-white text-slate-500 border border-slate-200 hover:border-blue-300'
                            }`}
                    >
                        {c.label}
                    </button>
                ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
                <div className="relative group w-full sm:w-96">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-500 transition-colors" size={18} />
                    <input
                        type="text"
                        placeholder="Buscar por carpeta (nombre del empleado)..."
                        value={busqueda}
                        onChange={(e) => setBusqueda(e.target.value)}
                        className="w-full pl-12 pr-4 py-3 bg-white border-2 border-slate-100 focus:border-blue-400 rounded-2xl outline-none transition-all text-sm font-medium shadow-sm"
                    />
                </div>
                <button
                    onClick={fetchFolders}
                    className="p-3 bg-white border border-slate-200 rounded-xl text-slate-500 hover:bg-slate-50 transition-all shadow-sm"
                    title="Refrescar"
                >
                    <RefreshCcw size={18} className={loadingFolders ? 'animate-spin' : ''} />
                </button>
                <button
                    onClick={handleSync}
                    disabled={syncing}
                    className="h-11 px-4 flex items-center gap-2 bg-white border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 transition-all shadow-sm text-xs font-bold uppercase tracking-wide disabled:opacity-60"
                    title="Trae los archivos nuevos desde el OneDrive de Archivo Digital"
                >
                    <Cloud size={16} className={syncing ? 'animate-pulse' : ''} />
                    {syncing ? 'Sincronizando...' : 'Sincronizar'}
                </button>
            </div>

            {loadingFolders ? (
                <div className="flex flex-col items-center justify-center py-24 gap-4">
                    <Loader2 className="animate-spin text-blue-600" size={40} />
                    <p className="text-slate-400 font-bold text-sm uppercase tracking-widest">Cargando carpetas...</p>
                </div>
            ) : filteredFolders.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-24 gap-4 opacity-50">
                    <HardDrive size={48} className="text-slate-300" />
                    <p className="text-slate-400 font-bold text-sm uppercase tracking-widest">Sin documentos en esta categoría</p>
                </div>
            ) : (
                <div className="space-y-4">
                    {filteredFolders.map(({ carpeta, cantidad }) => {
                        const isOpen = expandedFolders.has(carpeta)
                        const docs = filesByFolder[carpeta]
                        const isLoadingFiles = loadingFiles.has(carpeta)
                        return (
                            <div key={carpeta} className="bg-white rounded-[2rem] border border-slate-100 shadow-sm overflow-hidden">
                                <button
                                    onClick={() => toggleFolder(carpeta)}
                                    className="w-full px-6 py-4 border-b border-slate-50 bg-slate-50/50 flex items-center gap-3 text-left hover:bg-slate-100/50 transition-colors"
                                >
                                    <div className="w-9 h-9 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600 shrink-0">
                                        <Folder size={18} />
                                    </div>
                                    <h3 className="font-bold text-slate-800">{carpeta}</h3>
                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-auto shrink-0">
                                        {cantidad} archivo{cantidad !== 1 ? 's' : ''}
                                    </span>
                                    {isOpen ? (
                                        <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                                    ) : (
                                        <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
                                    )}
                                </button>
                                {isOpen && (
                                    <div className="animate-in fade-in slide-in-from-top-2 duration-200">
                                        <div className="px-6 py-3 border-b border-slate-50 flex justify-end">
                                            <button
                                                type="button"
                                                onClick={() => setUploadCarpeta(carpeta)}
                                                className="flex items-center gap-2 text-xs font-bold text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 px-4 py-2 rounded-xl transition-colors"
                                            >
                                                <UploadCloud className="h-4 w-4" />
                                                Subir archivo
                                            </button>
                                        </div>
                                        {isLoadingFiles || !docs ? (
                                            <div className="flex items-center justify-center gap-2 py-8 text-slate-400 text-sm">
                                                <Loader2 className="h-4 w-4 animate-spin" /> Cargando archivos...
                                            </div>
                                        ) : (
                                            (() => {
                                                const grouped = new Map<string, Documento[]>()
                                                docs.forEach(doc => {
                                                    const key = classifySubcarpeta(doc.storage_path)
                                                    if (!grouped.has(key)) grouped.set(key, [])
                                                    grouped.get(key)!.push(doc)
                                                })
                                                return SUBCARPETAS_ORDEN.map(sub => {
                                                    const subKey = `${carpeta}::${sub}`
                                                    const isSubOpen = expandedSubcarpetas.has(subKey)
                                                    const docsSub = grouped.get(sub) || []
                                                    return (
                                                    <div key={sub}>
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleSubcarpeta(carpeta, sub)}
                                                            className="w-full px-6 py-2 bg-slate-50/70 border-b border-t border-slate-50 flex items-center gap-2 hover:bg-slate-100/70 transition-colors text-left"
                                                        >
                                                            <Folder className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                                                            <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">{sub}</span>
                                                            <span className="text-[10px] text-slate-400 ml-auto">{docsSub.length}</span>
                                                            {isSubOpen ? (
                                                                <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                                                            ) : (
                                                                <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                                                            )}
                                                        </button>
                                                        {isSubOpen && (
                                                        <div className="divide-y divide-slate-50 animate-in fade-in slide-in-from-top-2 duration-200">
                                                            {docsSub.length === 0 && (
                                                                <p className="px-6 py-4 text-xs text-slate-400 italic">Sin archivos en esta carpeta</p>
                                                            )}
                                                            {docsSub.map(doc => (
                                                                <div
                                                                    key={doc.id}
                                                                    className="w-full flex items-center justify-between px-6 py-3.5 hover:bg-blue-50/30 transition-colors text-left group"
                                                                >
                                                                    <div className="flex items-center gap-3 min-w-0 flex-1">
                                                                        <input
                                                                            type="checkbox"
                                                                            checked={selected.has(doc.id)}
                                                                            onChange={() => toggleSelect(doc)}
                                                                            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 shrink-0 cursor-pointer"
                                                                            title="Marcar para imprimir"
                                                                        />
                                                                        <button
                                                                            onClick={() => handleOpen(doc)}
                                                                            disabled={openingId === doc.id}
                                                                            className="flex items-center gap-3 min-w-0 flex-1 text-left"
                                                                        >
                                                                            <FileText className="h-4 w-4 text-slate-400 shrink-0" />
                                                                            <span className="text-sm font-medium text-slate-700 truncate">{doc.nombre_archivo}</span>
                                                                        </button>
                                                                    </div>
                                                                    <div className="flex items-center gap-3 shrink-0 pl-4">
                                                                        <span className="text-[10px] font-bold text-slate-400">{formatSize(doc.tamano_bytes)}</span>
                                                                        {openingId === doc.id ? (
                                                                            <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
                                                                        ) : (
                                                                            <ExternalLink className="h-4 w-4 text-slate-300 group-hover:text-blue-500 transition-colors cursor-pointer" onClick={() => handleOpen(doc)} />
                                                                        )}
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => triggerReplace(doc, carpeta)}
                                                                            disabled={replacingId === doc.id}
                                                                            className="p-1.5 rounded-lg text-slate-300 hover:text-blue-500 hover:bg-blue-50 transition-colors disabled:opacity-60"
                                                                            title="Reemplazar archivo"
                                                                        >
                                                                            {replacingId === doc.id ? (
                                                                                <Loader2 className="h-4 w-4 animate-spin" />
                                                                            ) : (
                                                                                <Pencil className="h-4 w-4" />
                                                                            )}
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setDocPorEliminar({ doc, carpeta })}
                                                                            className="p-1.5 rounded-lg text-slate-300 hover:text-red-500 hover:bg-red-50 transition-colors"
                                                                            title="Eliminar archivo"
                                                                        >
                                                                            <Trash2 className="h-4 w-4" />
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                            ))}
                                                        </div>
                                                        )}
                                                    </div>
                                                    )
                                                })
                                            })()
                                        )}
                                    </div>
                                )}
                            </div>
                        )
                    })}
                </div>
            )}

            <input
                ref={replaceInputRef}
                type="file"
                className="hidden"
                onChange={handleReplaceFileSelect}
            />

            <SubirArchivoModal
                isOpen={uploadCarpeta !== null}
                onClose={() => setUploadCarpeta(null)}
                categoria={categoria}
                carpetaOrigen={uploadCarpeta || ''}
                onUploaded={() => uploadCarpeta && handleFileUploaded(uploadCarpeta)}
            />

            <ConfirmDialog
                isOpen={docPorEliminar !== null}
                title="¿Eliminar este archivo?"
                description={`Se eliminará "${docPorEliminar?.doc.nombre_archivo}" de forma permanente. Esta acción no se puede deshacer.`}
                confirmLabel={eliminando ? 'Eliminando...' : 'Eliminar'}
                cancelLabel="Cancelar"
                variant="danger"
                onConfirm={handleConfirmDelete}
                onCancel={() => { if (!eliminando) setDocPorEliminar(null) }}
            />

            {selected.size > 0 && (
                <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-[#1e2f3d] text-white rounded-2xl shadow-xl px-5 py-3 flex items-center gap-4 animate-in fade-in slide-in-from-bottom-4 duration-200">
                    <span className="text-sm font-bold whitespace-nowrap">
                        {selected.size} archivo{selected.size !== 1 ? 's' : ''} seleccionado{selected.size !== 1 ? 's' : ''}
                    </span>
                    <button
                        onClick={() => setSelected(new Map())}
                        className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
                        title="Cancelar selección"
                    >
                        <X className="h-4 w-4" />
                    </button>
                    <button
                        onClick={handlePrintSelected}
                        disabled={printing}
                        className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-60 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wide transition-colors whitespace-nowrap"
                    >
                        {printing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
                        {printing ? 'Preparando...' : 'Imprimir seleccionados'}
                    </button>
                </div>
            )}
        </div>
    )
}
