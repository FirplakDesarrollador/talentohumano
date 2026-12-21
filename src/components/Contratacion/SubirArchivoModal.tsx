'use client'

import { useRef, useState } from 'react'
import { X, UploadCloud, FileText, Loader2, Check, AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'

const SUBCARPETAS = ['Contrato', 'Correspondencia', 'Documentos', 'Procesos disciplinarios', 'Soporte Afiliación'] as const

interface SubirArchivoModalProps {
    isOpen: boolean
    onClose: () => void
    categoria: string
    carpetaOrigen: string
    onUploaded: () => void
}

function formatSize(bytes: number) {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function SubirArchivoModal({ isOpen, onClose, categoria, carpetaOrigen, onUploaded }: SubirArchivoModalProps) {
    const [subcarpeta, setSubcarpeta] = useState<(typeof SUBCARPETAS)[number]>('Documentos')
    const [files, setFiles] = useState<File[]>([])
    const [isSaving, setIsSaving] = useState(false)
    // Mientras sube, marca cada archivo como 'pendiente' | 'ok' | 'error' para
    // que se vea el progreso de la tanda en vez de un solo spinner generico.
    const [progress, setProgress] = useState<Record<number, 'pendiente' | 'subiendo' | 'ok' | 'error'>>({})
    const [justFinished, setJustFinished] = useState(false)
    const fileInputRef = useRef<HTMLInputElement>(null)

    if (!isOpen) return null

    const handleClose = () => {
        if (isSaving) return
        setFiles([])
        setProgress({})
        setJustFinished(false)
        setSubcarpeta('Documentos')
        onClose()
    }

    const addFiles = (incoming: FileList | null) => {
        if (!incoming || incoming.length === 0) return
        // Hay que copiar el FileList a un array YA, de forma sincronica: es una
        // referencia viva al input, y el onChange la vacia justo despues
        // (e.target.value = ''). Si Array.from(incoming) se evalua mas tarde,
        // dentro del updater de setFiles, React puede ejecutarlo despues de
        // ese reset y terminar agregando un array vacio.
        const newFiles = Array.from(incoming)
        setFiles(prev => [...prev, ...newFiles])
    }

    const removeFile = (index: number) => {
        setFiles(prev => prev.filter((_, i) => i !== index))
    }

    const handleSave = async () => {
        if (files.length === 0) {
            toast.error('Selecciona al menos un archivo')
            return
        }
        setIsSaving(true)
        const initialProgress: Record<number, 'pendiente' | 'subiendo' | 'ok' | 'error'> = {}
        files.forEach((_, i) => { initialProgress[i] = 'pendiente' })
        setProgress(initialProgress)

        let successCount = 0
        const failedNames: string[] = []
        const stillPending: File[] = []

        // Secuencial a proposito: cada subida tambien espeja el archivo a
        // OneDrive por detras, asi que no conviene dispararlas todas a la vez.
        for (let i = 0; i < files.length; i++) {
            const file = files[i]
            setProgress(prev => ({ ...prev, [i]: 'subiendo' }))
            try {
                const formData = new FormData()
                formData.append('file', file)
                formData.append('categoria', categoria)
                formData.append('carpetaOrigen', carpetaOrigen)
                formData.append('subcarpeta', subcarpeta)

                const res = await fetch('/api/archivo-digital/subir', { method: 'POST', body: formData })
                const json = await res.json()
                if (!res.ok) throw new Error(json.error || 'No se pudo subir el archivo')

                setProgress(prev => ({ ...prev, [i]: 'ok' }))
                successCount++
                onUploaded()
            } catch (error: any) {
                setProgress(prev => ({ ...prev, [i]: 'error' }))
                failedNames.push(`${file.name}${error.message ? `: ${error.message}` : ''}`)
                stillPending.push(file)
            }
        }

        if (successCount > 0) {
            toast.success(`${successCount} archivo${successCount !== 1 ? 's' : ''} subido${successCount !== 1 ? 's' : ''} correctamente`)
        }

        if (failedNames.length === 0) {
            // Deja ver el check de "listo" un momento antes de cerrar: con un
            // solo archivo la subida es casi instantanea y si se cierra de
            // inmediato parece que no paso nada.
            setJustFinished(true)
            await new Promise(resolve => setTimeout(resolve, 900))
            setIsSaving(false)
            handleClose()
        } else {
            toast.error(`No se pudo subir ${failedNames.length} archivo${failedNames.length !== 1 ? 's' : ''}: ${failedNames.join(' | ')}`)
            // Deja solo los que fallaron seleccionados, para reintentar sin
            // tener que volver a elegir los que ya subieron bien.
            setIsSaving(false)
            setFiles(stillPending)
            setProgress({})
        }
    }

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300">
            <div className="bg-white rounded-[28px] w-full max-w-[480px] flex flex-col overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300 border border-gray-100 max-h-[90vh]">
                <div className="bg-[#1D3557] text-white p-6 relative shrink-0">
                    <button
                        onClick={handleClose}
                        disabled={isSaving}
                        className="absolute right-5 top-5 text-white/50 hover:text-white transition-colors p-1 disabled:opacity-40"
                    >
                        <X className="h-5 w-5" />
                    </button>
                    <div className="flex items-center gap-3">
                        <div className="bg-white/10 p-2.5 rounded-2xl">
                            <UploadCloud className="h-6 w-6 text-white" />
                        </div>
                        <div>
                            <h3 className="text-lg font-black uppercase tracking-tight">Subir archivos</h3>
                            <p className="text-blue-200/70 text-xs font-bold uppercase tracking-widest mt-0.5 truncate max-w-[320px]">
                                {carpetaOrigen}
                            </p>
                        </div>
                    </div>
                </div>

                <div className="p-6 space-y-5 overflow-y-auto">
                    <div className="space-y-2">
                        <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                            Carpeta destino
                        </label>
                        <select
                            value={subcarpeta}
                            onChange={(e) => setSubcarpeta(e.target.value as (typeof SUBCARPETAS)[number])}
                            disabled={isSaving}
                            className="w-full h-12 rounded-2xl border-2 border-gray-100 bg-white px-4 text-sm font-semibold focus:border-[#1D3557] focus:outline-none transition-all disabled:opacity-50"
                        >
                            {SUBCARPETAS.map((s) => (
                                <option key={s} value={s}>{s}</option>
                            ))}
                        </select>
                    </div>

                    <div className="space-y-2">
                        <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                            Archivos {files.length > 0 ? `(${files.length})` : ''}
                        </label>
                        <input
                            type="file"
                            ref={fileInputRef}
                            multiple
                            className="hidden"
                            disabled={isSaving}
                            onChange={(e) => { addFiles(e.target.files); e.target.value = '' }}
                        />
                        <div
                            onClick={() => fileInputRef.current?.click()}
                            className={`flex flex-col items-center justify-center gap-2 h-28 rounded-2xl border-2 border-dashed transition-all cursor-pointer ${files.length > 0 ? 'border-blue-300 bg-blue-50/40' : 'border-gray-200 hover:border-blue-300 hover:bg-gray-50'
                                } ${isSaving ? 'pointer-events-none opacity-50' : ''}`}
                        >
                            <UploadCloud className="h-7 w-7 text-gray-400" />
                            <span className="text-xs font-bold text-gray-400 uppercase tracking-widest px-4 text-center">
                                {files.length > 0 ? 'Agregar más archivos' : 'Haz clic para elegir uno o varios archivos'}
                            </span>
                        </div>

                        {files.length > 0 && (
                            <div className="divide-y divide-gray-50 border-2 border-gray-100 rounded-2xl overflow-hidden max-h-48 overflow-y-auto">
                                {files.map((file, i) => (
                                    <div key={`${file.name}-${i}`} className="flex items-center gap-3 px-4 py-2.5">
                                        {progress[i] === 'ok' ? (
                                            <Check className="h-4 w-4 text-emerald-500 shrink-0" />
                                        ) : progress[i] === 'error' ? (
                                            <AlertCircle className="h-4 w-4 text-red-500 shrink-0" />
                                        ) : progress[i] === 'subiendo' ? (
                                            <Loader2 className="h-4 w-4 text-blue-500 animate-spin shrink-0" />
                                        ) : (
                                            <FileText className="h-4 w-4 text-slate-400 shrink-0" />
                                        )}
                                        <span className="text-sm font-medium text-slate-700 truncate flex-1">{file.name}</span>
                                        <span className="text-[10px] font-bold text-slate-400 shrink-0">{formatSize(file.size)}</span>
                                        {!isSaving && (
                                            <button
                                                type="button"
                                                onClick={() => removeFile(i)}
                                                className="p-1 rounded-lg text-slate-300 hover:text-red-500 hover:bg-red-50 transition-colors shrink-0"
                                            >
                                                <X className="h-3.5 w-3.5" />
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                <div className="p-6 pt-0 flex gap-3 shrink-0">
                    <Button
                        variant="outline"
                        onClick={handleClose}
                        disabled={isSaving}
                        className="flex-1 h-12 rounded-2xl border-2 border-gray-200 font-bold"
                    >
                        Cancelar
                    </Button>
                    <Button
                        onClick={handleSave}
                        disabled={isSaving || files.length === 0}
                        className="flex-1 h-12 rounded-2xl bg-[#1D3557] hover:bg-[#16283F] font-bold"
                    >
                        {justFinished ? (
                            <><Check className="mr-2 h-4 w-4" /> ¡Listo!</>
                        ) : isSaving ? (
                            <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Subiendo...</>
                        ) : (
                            `Guardar ${files.length > 1 ? `${files.length} archivos` : 'archivo'}`
                        )}
                    </Button>
                </div>
            </div>
        </div>
    )
}
