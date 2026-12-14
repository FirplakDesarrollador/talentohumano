-- Paso final del cifrado de empleados.salario: ya desplegado el codigo que
-- lee/escribe empleados.salario_enc (cifrado), se quita la columna en texto
-- plano y se actualiza la unica vista que dependia de ella para no exponer
-- el salario a quien solo tenga acceso directo a la base de datos.
drop view reportes.vw_personal_activos_retirados;

create view reportes.vw_personal_activos_retirados as
 SELECT e.id AS cedula_codigo,
    e."nombreCompleto" AS nombre,
    e.cargo,
    e.area,
    e.planta AS centro_costos,
    e.ciudad,
    COALESCE(e.planta, e.area) AS canal_segmento,
    e.jefe AS jefe_directo,
    COALESCE(e.primer_ingreso, e.fecha_inicio_contrato_actual) AS fecha_ingreso,
    COALESCE(r.fecha_retiro, to_char(r.created_at, 'YYYY-MM-DD'::text)) AS fecha_retiro,
    e.tipo_contrato,
        CASE
            WHEN e.activo = true THEN 'Activo'::text
            ELSE 'Retirado'::text
        END AS estado_laboral
   FROM empleados e
     LEFT JOIN retiro_personal r ON e.id = r.empleado_id
  WHERE e.activo = true OR e.activo = false AND (r.created_at >= '2025-01-01 00:00:00+00'::timestamp with time zone OR r.fecha_retiro ~~ '%2025%'::text OR r.fecha_retiro ~~ '%2026%'::text OR e.primer_ingreso >= '2025-01-01'::date);

alter table empleados drop column salario;
