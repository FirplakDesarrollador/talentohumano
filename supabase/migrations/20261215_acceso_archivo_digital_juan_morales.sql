-- Permiso acotado solo al modulo Archivo Digital (sin dar is_th_admin(),
-- que tambien abre candidatos, vacantes, solicitudes de personal, etc).
-- La lista de correos debe reflejar ARCHIVO_DIGITAL_CON_ACCESO en
-- src/lib/constants/roles.ts.
create or replace function public.is_archivo_digital_autorizado()
returns boolean
language sql
security definer
set search_path = 'public'
as $$
  select is_th_admin() or coalesce(auth.jwt() ->> 'email', '') in (
    'juan.morales@firplak.com'
  );
$$;

create policy "Archivo digital: acceso extendido leen indice"
on public.archivo_digital_documentos
for select
using (is_archivo_digital_autorizado());

create policy "Archivo digital: acceso extendido leen storage"
on storage.objects
for select
using (bucket_id = 'archivo-digital' and is_archivo_digital_autorizado());
