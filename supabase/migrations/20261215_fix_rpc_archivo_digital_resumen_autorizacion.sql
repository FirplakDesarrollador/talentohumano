-- get_archivo_digital_resumen (usada por ArchivoDigitalTab para listar las
-- carpetas por categoria) tenia el chequeo de autorizacion hardcodeado a
-- is_th_admin(), por fuera de las politicas RLS -- asi que el nuevo permiso
-- acotado (is_archivo_digital_autorizado(), ya usado en las politicas RLS
-- de archivo_digital_documentos y storage.objects) no la cubria y Juan
-- Carlos no veia ninguna carpeta pese a tener acceso al modulo.
create or replace function public.get_archivo_digital_resumen(p_categoria text)
returns table(carpeta_origen text, cantidad bigint)
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
    if not public.is_archivo_digital_autorizado() then
        raise exception 'No autorizado';
    end if;

    return query
    select coalesce(d.carpeta_origen, 'Sin carpeta') as carpeta_origen, count(*) as cantidad
    from archivo_digital_documentos d
    where d.categoria = p_categoria
    group by coalesce(d.carpeta_origen, 'Sin carpeta')
    order by 1;
end;
$function$;
