-- El 2026-12-14 una actualizacion masiva de cargos (310 empleados, hecha con
-- service role fuera de la app) dejo a un empleado con el cargo "Operario
-- general de producción", un valor que no existe en la tabla cargos y no
-- corresponde a su cargo real. Nadie lo noto hasta que alguien lo reporto
-- dias despues. Este trigger no bloquea nada (los cargos nuevos legitimos
-- a veces tardan en agregarse a la tabla cargos, y una importacion masiva
-- no se puede frenar por eso) pero deja un registro consultable para
-- detectar este tipo de caso a tiempo la proxima vez.
create table if not exists cargo_fuera_de_catalogo_log (
    id bigint generated always as identity primary key,
    empleado_id bigint not null,
    "nombreCompleto" text,
    cargo_nuevo text,
    cargo_anterior text,
    modified_by text,
    detectado_at timestamptz not null default now()
);

create or replace function alertar_cargo_fuera_de_catalogo()
returns trigger
language plpgsql
as $$
begin
    if NEW.cargo is distinct from OLD.cargo
       and NEW.cargo is not null and NEW.cargo <> ''
       and not exists (
           select 1 from cargos c where lower(trim(c.cargo)) = lower(trim(NEW.cargo))
       )
    then
        insert into cargo_fuera_de_catalogo_log (empleado_id, "nombreCompleto", cargo_nuevo, cargo_anterior, modified_by)
        values (NEW.id, NEW."nombreCompleto", NEW.cargo, OLD.cargo, NEW.modified_by);
    end if;
    return NEW;
end;
$$;

drop trigger if exists alertar_cargo_fuera_de_catalogo_trg on empleados;
create trigger alertar_cargo_fuera_de_catalogo_trg
    after update on empleados
    for each row
    execute function alertar_cargo_fuera_de_catalogo();
