-- Mantiene sincronizado el permiso administrativo de base de datos con
-- ADMIN_EMAILS en src/lib/constants/roles.ts.
create or replace function public.is_th_admin()
returns boolean
language sql
security definer
set search_path = public
as $function$
  select lower(coalesce(auth.jwt() ->> 'email', '')) in (
    'milton.rendon@firplak.com',
    'angie.zapata@firplak.com',
    'talentos@firplak.com',
    'camila.jimenez@firplak.com',
    'renata.lainez@firplak.com',
    'analista2.desarrollo@firplak.com',
    'alejandro.isaza@firplak.com',
    'daniel.jimenez@firplak.com',
    'juan.bedoya@firplak.com',
    'maria.sierra@firplak.com'
  );
$function$;
