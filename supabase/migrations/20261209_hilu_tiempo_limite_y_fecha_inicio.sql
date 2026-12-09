-- Corrige fase_I/fase_L: no tenian default en created_at (a diferencia de
-- fase_H), por lo que quedaban en NULL cuando el codigo que inicializa las 4
-- fases de un cargo (src/app/entrenamiento/[cedula]/page.tsx) no lo pasaba
-- explicitamente. Se agrega el mismo default que fase_H y se hace backfill
-- de los registros historicos usando la fecha de fase_H del mismo
-- empleado+cargo (las 4 fases se crean juntas al iniciar el entrenamiento).
--
-- Ademas, se agrega "tiempo_limite" (dias, por cargo, desde cargos.TiempoH/
-- TiempoI/TiempoL) a las vistas query_fase_h/i/l y se propaga a traves de
-- query_hilu, para mostrar en la UI cuanto tiempo tiene cada fase y marcarla
-- como atrasada si se supera.

alter table "fase_I" alter column created_at set default now();
alter table "fase_L" alter column created_at set default now();

update "fase_I" fi
set created_at = sub.created_at
from (
    select distinct on (fh.empleado_id, normalize_cargo(fh.cargo))
        fh.empleado_id, normalize_cargo(fh.cargo) as norm_cargo, fh.created_at
    from "fase_H" fh
    order by fh.empleado_id, normalize_cargo(fh.cargo), fh.created_at asc
) sub
where fi.empleado_id = sub.empleado_id
  and normalize_cargo(fi.cargo) = sub.norm_cargo
  and fi.created_at is null;

update "fase_L" fl
set created_at = sub.created_at
from (
    select distinct on (fh.empleado_id, normalize_cargo(fh.cargo))
        fh.empleado_id, normalize_cargo(fh.cargo) as norm_cargo, fh.created_at
    from "fase_H" fh
    order by fh.empleado_id, normalize_cargo(fh.cargo), fh.created_at asc
) sub
where fl.empleado_id = sub.empleado_id
  and normalize_cargo(fl.cargo) = sub.norm_cargo
  and fl.created_at is null;

create or replace view public.query_fase_h as
 SELECT em.id AS cedula,
    em."nombreCompleto",
    em.cargo,
    em.planta,
    em.jefe,
    em.activo,
    em.cargo_titular,
    fh.id AS fh_id,
    fh.created_at AS fh_created_at,
    fh.created_by AS fh_created_by_id,
    ucb.nombre AS fh_created_by_nombre,
    fh.modified_at AS fh_modified_at,
    fh.modified_by AS fh_modified_by_id,
    umb.nombre AS fh_modified_by_nombre,
    fh.induccion_th AS fh_induccion_th,
    fh.induccion_th_fecha AS fh_induccion_th_fecha,
    fh.induccion_th_responsable_id AS fh_induccion_th_responsable_id,
    uth.nombre AS fh_induccion_th_responsable_nombre,
    fh.induccion_planta AS fh_induccion_planta,
    fh.induccion_planta_fecha AS fh_induccion_planta_fecha,
    fh.induccion_planta_responsable_id AS fh_induccion_planta_responsable_id,
    upt.nombre AS fh_induccion_planta_responsable_nombre,
    fh.aros_seguridad AS fh_aros_seguridad,
    fh.aros_seguridad_fecha AS fh_aros_seguridad_fecha,
    fh.aros_seguridad_responsable_id AS fh_aros_seguridad_responsable_id,
    uas.nombre AS fh_aros_seguridad_responsable_nombre,
    fh.puesto_piloto AS fh_puesto_piloto,
    fh.puesto_piloto_fecha AS fh_puesto_piloto_fecha,
    fh.puesto_piloto_responsable_id AS fh_puesto_piloto_responsable_id,
    fh.explicacion_puesto AS fh_explicacion_puesto,
    fh.explicacion_puesto_fecha AS fh_explicacion_puesto_fecha,
    fh.explicacion_puesto_responsable_id AS fh_explicacion_puesto_responsable_id,
    uep.nombre AS fh_explicacion_puesto_responsable_nombre,
    uep.correo AS fh_explicacion_puesto_responsable_correo,
    fh.observacion_puesto AS fh_observacion_puesto,
    fh.observacion_puesto_fecha AS fh_observacion_puesto_fecha,
    fh.observacion_puesto_responsable_id AS fh_observacion_puesto_responsable_id,
    uop.nombre AS fh_observacion_puesto_responsable_nombre,
    uop.correo AS fh_observacion_puesto_responsable_correo,
    fh.comentario AS fh_comentario,
    fh.fecha_finalizacion_fase AS fh_fecha_finalizacion_fase,
    fh.cargo AS fh_cargo,
    fh.firma_empleado AS fh_firma_empleado,
    fh.firma_supervisor AS fh_firma_supervisor,
    fh.completado AS fh_completado,
    fh.evidencias AS fh_evidencias,
    round((COALESCE(fh.induccion_th::integer, 0) + COALESCE(fh.induccion_planta::integer, 0) + COALESCE(fh.puesto_piloto::integer, 0) + COALESCE(fh.explicacion_puesto::integer, 0) + COALESCE(fh.observacion_puesto::integer, 0))::numeric / 5.0, 2) AS fh_avance,
    date_part('day'::text, COALESCE(fh.fecha_finalizacion_fase::timestamp with time zone, now()) - fh.created_at::timestamp with time zone) AS fh_dias_transcurridos,
    fh.curso_5s AS fh_curso_5s,
    c."TiempoH" AS fh_tiempo_limite
   FROM "fase_H" fh
     LEFT JOIN empleados em ON fh.empleado_id = em.id
     LEFT JOIN usuarios umb ON fh.modified_by = umb.id
     LEFT JOIN usuarios ucb ON fh.created_by = ucb.id
     LEFT JOIN usuarios uth ON fh.induccion_th_responsable_id = uth.id
     LEFT JOIN usuarios upt ON fh.induccion_planta_responsable_id = upt.id
     LEFT JOIN usuarios uas ON fh.aros_seguridad_responsable_id = uas.id
     LEFT JOIN usuarios uep ON fh.puesto_piloto_responsable_id = uep.id
     LEFT JOIN usuarios uop ON fh.puesto_piloto_responsable_id = uop.id
     LEFT JOIN cargos c ON normalize_cargo(c.cargo) = normalize_cargo(fh.cargo);

create or replace view public.query_fase_i as
 SELECT em.id AS cedula,
    em."nombreCompleto",
    em.cargo,
    em.planta,
    em.jefe,
    fi.id AS fi_id,
    fi.created_at AS fi_created_at,
    fi.created_by AS fi_created_by_id,
    ucb.nombre AS fi_created_by_nombre,
    fi.modified_at AS fi_modified_at,
    fi.modified_by AS fi_modified_by_id,
    umb.nombre AS fi_modified_by_nombre,
    fi.actitud AS fi_actitud,
    fi.aprendizaje AS fi_aprendizaje,
    fi.destreza AS fi_destreza,
    fi.conocimiento AS fi_conocimiento,
    fi.calificaciones_fecha AS fi_calificaciones_fecha,
    fi.calificaciones_responsable_id AS fi_calificaciones_responsable_id,
    uca.nombre AS fi_calificaciones_responsable_nombre,
    fi.titular AS fi_titular,
    fi.estandar_hdt AS fi_estandar_hdt,
    fi.estandar_hdt_fecha AS fi_estandar_hdt_fecha,
    fi.estandar_hdt_responsable_id AS fi_estandar_hdt_responsable_id,
    uep.nombre AS fi_estandar_hdt_responsable_nombre,
    fi.entrenamiento_calidad AS fi_entrenamiento_calidad,
    fi.entrenamiento_calidad_fecha AS fi_entrenamiento_calidad_fecha,
    fi.entrenamiento_calidad_responsable_id AS fi_entrenamiento_calidad_responsable_id,
    uec.nombre AS fi_entrenamiento_calidad_responsable_nombre,
    fi.hace_acompanado AS fi_hace_acompanado,
    fi.hace_acompanado_fecha AS fi_hace_acompanado_fecha,
    fi.hace_acompanado_responsable_id AS fi_hace_acompanado_responsable_id,
    uha.nombre AS fi_hace_acompanado_responsable_nombre,
    fi.hace_solo AS fi_hace_solo,
    fi.hace_solo_fecha AS fi_hace_solo_fecha,
    fi.hace_solo_responsable_id AS fi_hace_solo_responsable_id,
    uhs.nombre AS fi_hace_solo_responsable_nombre,
    fi.comentario AS fi_comentario,
    fi.fecha_finalizacion_fase AS fi_fecha_finalizacion_fase,
    fi.entrenado_por AS fi_entrenado_por,
    fi.cargo AS fi_cargo,
    fi.firma_empleado AS fi_firma_empleado,
    fi.firma_supervisor AS fi_firma_supervisor,
    fi.completado AS fi_completado,
    fi.evidencias AS fi_evidencias,
    round((COALESCE(fi.estandar_hdt::integer, 0) + COALESCE(fi.entrenamiento_calidad::integer, 0) + COALESCE(fi.hace_acompanado::integer, 0) + COALESCE(fi.hace_solo::integer, 0))::numeric / 4.0, 2) AS fi_avance,
    date_part('day'::text, COALESCE(fi.fecha_finalizacion_fase::timestamp with time zone, now()) - fi.created_at::timestamp with time zone) AS fi_dias_transcurridos,
    round((fi.actitud + fi.aprendizaje + fi.destreza + fi.conocimiento)::numeric / 4.0, 1) AS fi_calificacion,
    fi.curso_5s AS fi_curso_5s,
    fi.detalles AS fi_detalles,
    c."TiempoI" AS fi_tiempo_limite
   FROM "fase_I" fi
     LEFT JOIN empleados em ON fi.empleado_id = em.id
     LEFT JOIN usuarios umb ON fi.modified_by = umb.id
     LEFT JOIN usuarios uca ON fi.calificaciones_responsable_id = uca.id
     LEFT JOIN usuarios ucb ON fi.created_by = ucb.id
     LEFT JOIN usuarios uep ON fi.estandar_hdt_responsable_id = uep.id
     LEFT JOIN usuarios uec ON fi.entrenamiento_calidad_responsable_id = uec.id
     LEFT JOIN usuarios uhs ON fi.hace_solo_responsable_id = uhs.id
     LEFT JOIN usuarios uha ON fi.hace_acompanado_responsable_id = uha.id
     LEFT JOIN cargos c ON normalize_cargo(c.cargo) = normalize_cargo(fi.cargo);

create or replace view public.query_fase_l as
 SELECT em.id AS cedula,
    em."nombreCompleto",
    em.cargo,
    em.planta,
    em.jefe,
    fl.id AS fl_id,
    fl.created_at AS fl_created_at,
    fl.created_by AS fl_created_by_id,
    ucb.nombre AS fl_created_by_nombre,
    fl.modified_at AS fl_modified_at,
    fl.modified_by AS fl_modified_by_id,
    umb.nombre AS fl_modified_by_nombre,
    umb.correo AS fl_modified_by_correo,
    fl.cumple_calidad AS fl_cumple_calidad,
    fl.cumple_estandar AS fl_cumple_estandar,
    fl.cumple_tiempo AS fl_cumple_tiempo,
    fl.cumple_mantenimiento_autonomo AS fl_cumple_mantenimiento_autonomo,
    fl.comentario AS fl_comentario,
    fl.fecha_finalizacion_fase AS fl_fecha_finalizacion_fase,
    fl.cargo AS fl_cargo,
    fl.firma_empleado AS fl_firma_empleado,
    fl.firma_supervisor AS fl_firma_supervisor,
    fl.completado AS fl_completado,
    fl.evidencias AS fl_evidencias,
    round((COALESCE(fl.cumple_calidad::integer, 0) + COALESCE(fl.cumple_estandar::integer, 0) + COALESCE(fl.cumple_tiempo::integer, 0) + COALESCE(fl.cumple_mantenimiento_autonomo::integer, 0))::numeric / 4.0, 2) AS fl_avance,
    date_part('day'::text, COALESCE(fl.fecha_finalizacion_fase::timestamp with time zone, now()) - fl.created_at::timestamp with time zone) AS fl_dias_transcurridos,
    fl.detalles AS fl_detalles,
    c."TiempoL" AS fl_tiempo_limite
   FROM "fase_L" fl
     LEFT JOIN empleados em ON fl.empleado_id = em.id
     LEFT JOIN usuarios umb ON fl.modified_by = umb.id
     LEFT JOIN usuarios ucb ON fl.created_by = ucb.id
     LEFT JOIN cargos c ON normalize_cargo(c.cargo) = normalize_cargo(fl.cargo);

create or replace view public.query_hilu as
 SELECT qh.cedula,
    qh."nombreCompleto",
    qh.cargo,
    qh.planta,
    qh.jefe,
    qh.activo,
    qh.cargo_titular,
    qh.fh_id,
    qh.fh_created_at,
    qh.fh_created_by_id,
    qh.fh_created_by_nombre,
    qh.fh_modified_at,
    qh.fh_modified_by_id,
    qh.fh_modified_by_nombre,
    qh.fh_induccion_th,
    qh.fh_induccion_th_fecha,
    qh.fh_induccion_th_responsable_id,
    qh.fh_induccion_th_responsable_nombre,
    qh.fh_induccion_planta,
    qh.fh_induccion_planta_fecha,
    qh.fh_induccion_planta_responsable_id,
    qh.fh_induccion_planta_responsable_nombre,
    qh.fh_aros_seguridad,
    qh.fh_aros_seguridad_fecha,
    qh.fh_aros_seguridad_responsable_id,
    qh.fh_aros_seguridad_responsable_nombre,
    qh.fh_puesto_piloto,
    qh.fh_puesto_piloto_fecha,
    qh.fh_puesto_piloto_responsable_id,
    qh.fh_explicacion_puesto,
    qh.fh_explicacion_puesto_fecha,
    qh.fh_explicacion_puesto_responsable_id,
    qh.fh_explicacion_puesto_responsable_nombre,
    qh.fh_explicacion_puesto_responsable_correo,
    qh.fh_observacion_puesto,
    qh.fh_observacion_puesto_fecha,
    qh.fh_observacion_puesto_responsable_id,
    qh.fh_observacion_puesto_responsable_nombre,
    qh.fh_observacion_puesto_responsable_correo,
    qh.fh_comentario,
    qh.fh_fecha_finalizacion_fase,
    qh.fh_cargo,
    qh.fh_firma_empleado,
    qh.fh_firma_supervisor,
    qh.fh_completado,
    qh.fh_evidencias,
    qh.fh_avance,
    qh.fh_dias_transcurridos,
    qh.fh_curso_5s,
    qi.fi_id,
    qi.fi_created_at,
    qi.fi_created_by_id,
    qi.fi_created_by_nombre,
    qi.fi_modified_at,
    qi.fi_modified_by_id,
    qi.fi_modified_by_nombre,
    qi.fi_actitud,
    qi.fi_aprendizaje,
    qi.fi_destreza,
    qi.fi_conocimiento,
    qi.fi_calificaciones_fecha,
    qi.fi_calificaciones_responsable_id,
    qi.fi_calificaciones_responsable_nombre,
    qi.fi_titular,
    qi.fi_estandar_hdt,
    qi.fi_estandar_hdt_fecha,
    qi.fi_estandar_hdt_responsable_id,
    qi.fi_estandar_hdt_responsable_nombre,
    qi.fi_entrenamiento_calidad,
    qi.fi_entrenamiento_calidad_fecha,
    qi.fi_entrenamiento_calidad_responsable_id,
    qi.fi_entrenamiento_calidad_responsable_nombre,
    qi.fi_hace_acompanado,
    qi.fi_hace_acompanado_fecha,
    qi.fi_hace_acompanado_responsable_id,
    qi.fi_hace_acompanado_responsable_nombre,
    qi.fi_hace_solo,
    qi.fi_hace_solo_fecha,
    qi.fi_hace_solo_responsable_id,
    qi.fi_hace_solo_responsable_nombre,
    qi.fi_entrenado_por,
    qi.fi_comentario,
    qi.fi_fecha_finalizacion_fase,
    qi.fi_firma_empleado,
    qi.fi_firma_supervisor,
    qi.fi_completado,
    qi.fi_evidencias,
    qi.fi_avance,
    qi.fi_dias_transcurridos,
    qi.fi_calificacion,
    ql.fl_id,
    ql.fl_created_at,
    ql.fl_created_by_id,
    ql.fl_created_by_nombre,
    ql.fl_modified_at,
    ql.fl_modified_by_id,
    ql.fl_modified_by_nombre,
    ql.fl_cumple_calidad,
    ql.fl_cumple_estandar,
    ql.fl_cumple_tiempo,
    ql.fl_cumple_mantenimiento_autonomo,
    ql.fl_comentario,
    ql.fl_fecha_finalizacion_fase,
    ql.fl_firma_empleado,
    ql.fl_firma_supervisor,
    ql.fl_completado,
    ql.fl_evidencias,
    ql.fl_avance,
    ql.fl_dias_transcurridos,
    qu.fu_id,
    qu.fu_created_at,
    qu.fu_created_by_id,
    qu.fu_created_by_nombre,
    qu.fu_modified_at,
    qu.fu_modified_by_id,
    qu.fu_modified_by_nombre,
    qu.fu_capacitado_para_entrenar,
    qu.fu_entrena_solo,
    qu.fu_acompana_entrenamientos,
    qu.fu_comentario,
    qu.fu_fecha_finalizacion_fase,
    qu.fu_firma_empleado,
    qu.fu_firma_supervisor,
    qu.fu_completado,
    qu.fu_evidencias,
    qu.fu_avance,
    qu.fu_dias_transcurridos,
    COALESCE(qh.fh_dias_transcurridos, 0::double precision) + COALESCE(qi.fi_dias_transcurridos, 0::double precision) + COALESCE(ql.fl_dias_transcurridos, 0::double precision) + COALESCE(qu.fu_dias_transcurridos, 0::double precision) AS total_dias_entrenamiento,
    qi.fi_curso_5s,
    qi.fi_detalles,
    ql.fl_detalles,
    qu.fu_detalles,
    qh.fh_tiempo_limite,
    qi.fi_tiempo_limite,
    ql.fl_tiempo_limite
   FROM query_fase_h qh
     LEFT JOIN query_fase_i qi ON qh.cedula = qi.cedula AND normalize_cargo(qh.fh_cargo) = normalize_cargo(qi.fi_cargo)
     LEFT JOIN query_fase_l ql ON qh.cedula = ql.cedula AND normalize_cargo(qh.fh_cargo) = normalize_cargo(ql.fl_cargo)
     LEFT JOIN query_fase_u qu ON qh.cedula = qu.cedula AND normalize_cargo(qh.fh_cargo) = normalize_cargo(qu.fu_cargo);
