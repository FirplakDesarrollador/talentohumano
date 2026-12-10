-- Agrega el campo "Barrio" al formulario de postulacion, igual que Direccion,
-- Fecha y Lugar de Nacimiento: se captura en el candidato y se traslada al
-- empleado cuando se aprueba/contrata.

ALTER TABLE "BD_Postulacion"."Candidatos" ADD COLUMN IF NOT EXISTS barrio text;
ALTER TABLE public.empleados ADD COLUMN IF NOT EXISTS barrio text;

CREATE OR REPLACE FUNCTION public.save_postulacion(
    p_nombre_completo text,
    p_cedula text,
    p_telefono text,
    p_email text,
    p_eps text,
    p_pension text,
    p_cesantias text,
    p_banco text,
    p_cuenta_bancaria text,
    p_documentos jsonb,
    p_direccion text,
    p_fecha_nacimiento date,
    p_lugar_nacimiento text,
    p_beneficiarios jsonb,
    p_barrio text DEFAULT NULL
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_candidato_id UUID;
    v_doc RECORD;
    v_ben RECORD;
    v_ben_doc RECORD;
    v_beneficiario_id UUID;
    v_result JSONB;
BEGIN
    INSERT INTO "BD_Postulacion"."Candidatos" (
        nombre_completo, cedula, telefono, email, eps, pension, cesantias, banco, cuenta_bancaria, direccion, fecha_nacimiento, lugar_nacimiento, barrio, estado
    ) VALUES (
        p_nombre_completo, p_cedula, p_telefono, p_email, p_eps, p_pension, p_cesantias, p_banco, p_cuenta_bancaria, p_direccion, p_fecha_nacimiento, p_lugar_nacimiento, p_barrio, 'NUEVO'
    ) RETURNING id INTO v_candidato_id;

    FOR v_doc IN SELECT * FROM jsonb_to_recordset(p_documentos) AS x(tipo TEXT, url TEXT)
    LOOP
        INSERT INTO "BD_Postulacion"."Documentos" (
            candidato_id, tipo, url, estado
        ) VALUES (
            v_candidato_id, v_doc.tipo, v_doc.url, 'PENDIENTE'
        );
    END LOOP;

    IF p_beneficiarios IS NOT NULL THEN
        FOR v_ben IN SELECT * FROM jsonb_to_recordset(p_beneficiarios) AS x(parentesco TEXT, nombre_completo TEXT, documentos JSONB)
        LOOP
            INSERT INTO "BD_Postulacion"."Beneficiarios" (
                candidato_id, parentesco, nombre_completo
            ) VALUES (
                v_candidato_id, v_ben.parentesco, v_ben.nombre_completo
            ) RETURNING id INTO v_beneficiario_id;

            FOR v_ben_doc IN SELECT * FROM jsonb_to_recordset(v_ben.documentos) AS x(tipo TEXT, url TEXT)
            LOOP
                INSERT INTO "BD_Postulacion"."Documentos" (
                    candidato_id, beneficiario_id, tipo, url, estado
                ) VALUES (
                    v_candidato_id, v_beneficiario_id, v_ben_doc.tipo, v_ben_doc.url, 'PENDIENTE'
                );
            END LOOP;
        END LOOP;
    END IF;

    v_result := jsonb_build_object(
        'success', true,
        'candidato_id', v_candidato_id
    );

    RETURN v_result;
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object(
        'success', false,
        'error', SQLERRM
    );
END;
$function$;
