/**
 * Centralized levels (formerly roles) definitions for the application.
 * Based on the 'nivelCargo' column in the 'empleados' table.
 */
export const NIVELES_CARGO = {
    COORDINADOR: 'Coordinador',
    JEFE: 'Jefe',
    SUPERVISOR: 'Supervisor',
    GERENTE: 'Gerente',
    DIRECTOR: 'Director',
    OPERARIO: 'Operario',
    AUXILIAR: 'Auxiliar',
    ANALISTA: 'Analista',
    ESPECIALISTA: 'Especialista',
    PRACTICANTE: 'Practicante',
    TECNICO: 'Tecnico',
    PROMOTOR: 'Promotor',
    ASESOR: 'Asesor',
} as const;

export type NivelCargo = (typeof NIVELES_CARGO)[keyof typeof NIVELES_CARGO];

/**
 * Levels that have administrative privileges within the app modules.
 * Now restricted to specific emails ONLY.
 */
export const ADMIN_LEVELS: NivelCargo[] = [];

/**
 * Levels that can approve requests.
 * Used for general permissions and approval flows.
 */
export const APPROVER_LEVELS: NivelCargo[] = [
    NIVELES_CARGO.JEFE,
    NIVELES_CARGO.SUPERVISOR,
    NIVELES_CARGO.DIRECTOR,
    NIVELES_CARGO.GERENTE,
    NIVELES_CARGO.COORDINADOR,
    NIVELES_CARGO.ANALISTA,
    NIVELES_CARGO.ESPECIALISTA,
    NIVELES_CARGO.PRACTICANTE,
    NIVELES_CARGO.TECNICO,
    NIVELES_CARGO.PROMOTOR,
    NIVELES_CARGO.ASESOR,
];

/**
 * Levels that can access the Salary Increase module.
 * Restricted to: Coordinador, Jefe, Director, Gerente.
 */
export const AUMENTOS_SALARIALES_LEVELS: NivelCargo[] = [
    NIVELES_CARGO.COORDINADOR,
    NIVELES_CARGO.JEFE,
    NIVELES_CARGO.DIRECTOR,
    NIVELES_CARGO.GERENTE,
];

/**
 * Levels that can access the Ausentismos module.
 * Restricted to: Coordinador, Jefe, Supervisor, Gerente, Director.
 */
export const AUSENTISMOS_LEVELS: NivelCargo[] = [
    NIVELES_CARGO.COORDINADOR,
    NIVELES_CARGO.JEFE,
    NIVELES_CARGO.SUPERVISOR,
    NIVELES_CARGO.GERENTE,
    NIVELES_CARGO.DIRECTOR,
];

/**
 * Levels that can access the Procesos Disciplinarios module.
 * Restricted to: Coordinador, Jefe, Supervisor, Gerente, Director.
 */
export const PROCESOS_DISCIPLINARIOS_LEVELS: NivelCargo[] = [
    NIVELES_CARGO.COORDINADOR,
    NIVELES_CARGO.JEFE,
    NIVELES_CARGO.SUPERVISOR,
    NIVELES_CARGO.GERENTE,
    NIVELES_CARGO.DIRECTOR,
];

/**
 * Emails explicitly permitted to access the Procesos Disciplinarios module,
 * regardless of their nivelCargo.
 */
export const PROCESOS_DISCIPLINARIOS_EMAILS = [
    'luz.echeverri@firplak.com',
    'brian.sanchez@firplak.com',
];

/**
 * Levels with access to the Gestor de Personal module.
 * Roles NOT included will not see the module at all.
 * Excluded: Operario, Gerente, Auxiliar, Especialista, Practicante, Tecnico, Promotor, Asesor
 */
export const GESTOR_LEVELS: NivelCargo[] = [
    NIVELES_CARGO.JEFE,
    NIVELES_CARGO.SUPERVISOR,
    NIVELES_CARGO.DIRECTOR,
    NIVELES_CARGO.COORDINADOR,
    NIVELES_CARGO.ANALISTA,
];

/**
 * Emails explicitly blocked from the Gestor de Personal module,
 * regardless of their nivelCargo.
 */
export const GESTOR_EXCLUDED_EMAILS = [
    'pablo.carrizosa@firplak.com',
];

/**
 * Group of supervisors that can only see and partially edit employees from Muebles and Cefi.
 */
export const SUPERVISORES_MUEBLES_CEFI = [
    'supervisorproduccion@firplak.com',
    'alejandro.gonzalez@firplak.com',
    'juan.montoya@firplak.com',
    'supervisorcalidad@firplak.com',
    'jair.alvarez@firplak.com',
];

/**
 * Group of supervisors that can only see and partially edit employees from Calidad.
 */
export const SUPERVISORES_CALIDAD = [
    'supervisorcalidad3@firplak.com',
    'supervisorcalidad2@firplak.com'
];

/**
 * Group of supervisors that can only see and partially edit employees from Marmol Sintetico.
 */
export const SUPERVISORES_MARMOL = [
    'supervisorcalidad@firplak.com',
    'osnar.mejia@firplak.com',
    'dimer.vergara@firplak.com',
];

/**
 * Group of supervisors that can only see and partially edit employees from Almacen and CEDI.
 */
export const SUPERVISORES_ALMACEN_CEDI = [
    'arley.taborda@firplak.com',
    'almacen@firplak.com',
];

/**
 * Group of supervisors that can only see and partially edit employees from RTM and Fibra de vidrio.
 */
export const SUPERVISORES_RTM_FIBRA = [
    'david.ramirez@firplak.com',
];

/**
 * Combined list of supervisors with restricted editing permissions (only Laboral & DotaciÃ³n).
 */
export const RESTRICTED_SUPERVISORS = [
    ...SUPERVISORES_MUEBLES_CEFI,
    ...SUPERVISORES_CALIDAD,
    ...SUPERVISORES_MARMOL,
    ...SUPERVISORES_ALMACEN_CEDI,
    ...SUPERVISORES_RTM_FIBRA,
];

/**
 * Coordinators explicitly permitted to access the Gestor de Personal module.
 * These three emails can only see employees from the listed plants.
 * All other Coordinators are blocked from the module by default.
 */
export const COORDINADORES_CON_ACCESO = [
    'jakeline.chaverra@firplak.com',
    'estiven.londono@firplak.com',
    'maria.perez@firplak.com',
];

export const PLANTAS_COORDINADORES_PERMITIDAS = [
    'Calidad',
    'Moldes',
    'RTM',
    'RR Moldes',
    'Muebles',
    'Marmol sintetico',
    'Fibra de vidrio',
    'Cefi',
];

/**
 * Jefes explicitly permitted to access the Gestor de Personal module.
 * All other Jefes are blocked by default.
 * These users have the same plant access as coordinacioncalidad.
 */
export const JEFES_CON_ACCESO = [
    'coordinacioncalidad@firplak.com',
];

/**
 * Jefes with access restricted to Muebles and Cefi only.
 */
export const JEFES_MUEBLES_CEFI = [
    'juliana.ramirez@firplak.com',
];

/**
 * Jefes with access restricted to Almacen and CEDI only.
 */
export const JEFES_ALMACEN_CEDI = [
    'analistaabastecimiento@firplak.com',
];

/**
 * Jefes with access restricted to Ingenieria and Moldes only.
 */
export const JEFES_INGENIERIA_MOLDES = [
    'sara.aguilar@firplak.com',
];

/**
 * Jefes with access restricted to Mantenimiento only (HILU Operativa:
 * entrar, ver y editar los empleados de esa planta).
 */
export const JEFES_MANTENIMIENTO = [
    'roberto.aguilar@firplak.com',
    // Maria Elena Perez Ospina: conserva sus plantas de coordinadora y suma Mantenimiento
    'maria.perez@firplak.com',
];

/**
 * Non-supervisor employees explicitly granted access to the HILU Operativa
 * module, restricted to viewing/editing (phases H, I, L — not U) employees
 * from the Moldes plant only.
 */
export const HILU_OPERATIVA_RESTRINGIDA_MOLDES = [
    'brian.sanchez@firplak.com',
];

/**
 * Correos con acceso especial en HILU Operativa: pueden VER el registro
 * completo de CUALQUIER empleado sin importar la planta, pero cuando el
 * empleado esta fuera de su alcance normal por planta solo pueden EDITAR
 * el punto "Entrenamiento en mantenimiento autonomo del puesto" (fase I,
 * campo fi_mantenimiento_autonomo) — el resto del registro queda en solo
 * lectura. Dentro de su alcance normal por planta conservan los permisos
 * que ya tuvieran, sin cambios.
 */
export const HILU_OPERATIVA_MANTENIMIENTO_AUTONOMO_ACCESO = [
    'roberto.aguilar@firplak.com',
    'maria.perez@firplak.com',
];

/**
 * Non-supervisor employees granted the same Jefe-tier module access as
 * JEFES_INGENIERIA_MOLDES (Gestor de Personal, Ausentismos, Procesos
 * Disciplinarios, Aumentos Salariales), but restricted to the Moldes plant only.
 */
export const JEFES_MOLDES = [
    'brian.sanchez@firplak.com',
];

/**
 * Emails with plant-wide employee visibility in the Aumentos Salariales module
 * specifically (see/manage every employee in the listed plants, not only their
 * direct reports), in addition to whoever JEFES_MOLDES already covers there.
 * Sara Aguilar es Jefe de Ingenieria: esto cubre tambien a quienes reportan
 * indirectamente a ella (p. ej. un operario a cargo de alguien que a su vez
 * reporta a Sara), ya que el filtro normal solo compara jefe directo.
 */
export const AUMENTOS_SALARIALES_PLANTAS_EXTRA: Record<string, string[]> = {
    'sara.aguilar@firplak.com': ['Ingenieria', 'Moldes'],
};

/**
 * Directors explicitly permitted to access the Gestor de Personal module.
 * All other Directors are blocked by default.
 */
export const DIRECTORES_CON_ACCESO = [
    'hector.chinchilla@firplak.com',
];

export const PLANTAS_DIRECTORES_PERMITIDAS = [
    'Calidad', 'Cefi', 'Fibra de vidrio', 'Mantenimiento', 'Manufactura',
    'Marmol sintetico', 'Moldes', 'Muebles', 'Produccion', 'RR Moldes', 'RTM',
];

/**
 * Analistas explicitly permitted to access the Gestor de Personal module.
 * These can only VIEW the employee list â€” they cannot open individual records.
 * All other Analistas are blocked by default.
 */
export const ANALISTAS_CON_ACCESO = [
    'diana.morales@firplak.com',
    'marcela.gomez@firplak.com',
    'analista.sst@firplak.com',
];

/**
 * Users who can see the Ausentismos list but must not be able to open the
 * detail/edit view of any record.
 */
export const AUSENTISMOS_SIN_DETALLE = [
    'diana.morales@firplak.com',
    'marcela.gomez@firplak.com',
    'juan.marin@firplak.com',
    'analista.sst@firplak.com',
];

/**
 * Emails of users with full administrative privileges.
 * These emails override the 'nivelCargo' logic.
 */
export const ADMIN_EMAILS = [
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
];

/**
 * Correos sin privilegios de ADMIN_EMAILS que igual pueden entrar solo a la
 * pestaña Archivo Digital dentro de /contratacion (ver, subir, reemplazar y
 * eliminar documentos), sin ver Candidatos, Empleados ni Alertas de ese
 * módulo. Reflejado también a nivel de base de datos en la función SQL
 * is_archivo_digital_autorizado(), que debe mantenerse en sincronía con esta
 * lista.
 */
export const ARCHIVO_DIGITAL_CON_ACCESO = [
    'juan.morales@firplak.com',
];

/**
 * Emails of super administrators with access to sensitive modules
 * like the Admin Planner Dashboard integration.
 * Subset of ADMIN_EMAILS.
 */
export const SUPER_ADMIN_EMAILS = [
    'milton.rendon@firplak.com',
    'angie.zapata@firplak.com',
    'renata.lainez@firplak.com',
    'camila.jimenez@firplak.com',
    'analista2.desarrollo@firplak.com',
    'alejandro.isaza@firplak.com',
    'daniel.jimenez@firplak.com',
    'juan.bedoya@firplak.com'
];

/**
 * Admins who have full administrative access EXCEPT they must never see
 * employee salaries. Checked wherever a Salario field/value would otherwise
 * be shown to an admin, to subtract them from that visibility.
 */
export const ADMIN_EMAILS_SIN_SALARIO = [
    'talentos@firplak.com',
];

/**
 * Correos sin rol de admin que igual pueden ver/editar el salario en el
 * Gestor de Personal. Usado tanto en el formulario (para mostrar el campo)
 * como en la ruta de servidor que desencripta/encripta el salario (para
 * autorizar), asi que debe ser la unica fuente de verdad para esta lista.
 */
export const SALARIO_CON_ACCESO = ['ismael.correa@firplak.com'];

// For backward compatibility during migration
export const ROLES = NIVELES_CARGO;
export const ADMIN_ROLES = ADMIN_LEVELS;
export const APPROVER_ROLES = APPROVER_LEVELS;

/**
 * Gets the list of plants a supervisor is allowed to see/edit.
 * Returns null if the user has no plant-based restrictions.
 */
export function getPlantasPermitidas(email: string): string[] | null {
    if (email === 'hector.chinchilla@firplak.com') return null;
    // estiven.londono tiene visibilidad total para ver coordinadores, directores y jefes de todas las plantas
    if (email === 'estiven.londono@firplak.com') return null;

    // Un mismo correo puede aparecer en varias listas de plantas (p. ej. un supervisor
    // agregado a un grupo adicional sin quitarlo del suyo original), así que se acumulan
    // todas las coincidencias en vez de devolver solo la primera lista que aplique.
    const plantas = new Set<string>();

    if (SUPERVISORES_MUEBLES_CEFI.includes(email)) { plantas.add('Muebles'); plantas.add('Cefi'); }
    if (SUPERVISORES_CALIDAD.includes(email)) {
        plantas.add('Calidad');
        if (email === 'supervisorcalidad3@firplak.com') plantas.add('RR Moldes');
    }
    if (SUPERVISORES_MARMOL.includes(email)) plantas.add('Marmol sintetico');
    if (SUPERVISORES_ALMACEN_CEDI.includes(email)) { plantas.add('Almacen'); plantas.add('CEDI'); }
    if (SUPERVISORES_RTM_FIBRA.includes(email)) {
        plantas.add('RTM');
        plantas.add('Fibra de vidrio');
        if (email === 'david.ramirez@firplak.com') plantas.add('Marmol sintetico');
    }
    if (COORDINADORES_CON_ACCESO.includes(email)) {
        PLANTAS_COORDINADORES_PERMITIDAS.forEach(p => plantas.add(p));
        // Jakeline Chaverra: suma Quarzstone a sus plantas de coordinadora
        if (email === 'jakeline.chaverra@firplak.com') plantas.add('Quarzstone');
    }
    if (JEFES_CON_ACCESO.includes(email)) PLANTAS_COORDINADORES_PERMITIDAS.forEach(p => plantas.add(p));
    if (JEFES_MUEBLES_CEFI.includes(email)) {
        plantas.add('Muebles');
        plantas.add('Cefi');
        if (email === 'juliana.ramirez@firplak.com') { plantas.add('Calidad'); plantas.add('Marmol sintetico'); }
    }
    if (JEFES_ALMACEN_CEDI.includes(email)) { plantas.add('Almacen'); plantas.add('CEDI'); }
    if (JEFES_INGENIERIA_MOLDES.includes(email)) { plantas.add('Ingenieria'); plantas.add('Moldes'); }
    if (JEFES_MOLDES.includes(email)) plantas.add('Moldes');
    if (JEFES_MANTENIMIENTO.includes(email)) plantas.add('Mantenimiento');
    if (DIRECTORES_CON_ACCESO.includes(email)) PLANTAS_DIRECTORES_PERMITIDAS.forEach(p => plantas.add(p));

    // Calidad se dividio en sub-areas por planta (Fibra/Marmol/Muebles/Cefi (Calidad)),
    // ademas de la generica "Calidad" que sigue existiendo. Quien tenia acceso a
    // "Calidad" debe seguir viendo a esos mismos empleados aunque su area haya
    // cambiado de nombre.
    if (plantas.has('Calidad')) {
        plantas.add('Fibra (Calidad)');
        plantas.add('Marmol (Calidad)');
        plantas.add('Muebles (Calidad)');
        plantas.add('Cefi (Calidad)');
    }

    if (plantas.size === 0) return null;
    return Array.from(plantas);
}

/**
 * Scoped overrides that grant a specific user edit access to a specific
 * employee's HILU Administrativa record, without affecting any other
 * permission the user has (or doesn't have).
 * Key: user email. Value: list of employee ids (cedula) they may edit.
 */
export const HILU_ADMIN_EDIT_OVERRIDES: Record<string, number[]> = {
    // Andrey Uribe Cano -> puede editar unicamente la HILU Administrativa de Jesus Angel Villalobos Rincon
    'practicontabilidad@firplak.com': [6524368],
    // Roberto Aguilar (Jefe de Mantenimiento) -> puede ver/editar unicamente la HILU Administrativa de Maria Elena Perez Ospina
    'roberto.aguilar@firplak.com': [1017173682],
    // Maria Isabel Escobar (supervisora de Calidad) -> puede ver/editar la HILU Administrativa de Brian Stiven Sanchez Hernandez
    'supervisorcalidad3@firplak.com': [1192727809],
};

/**
 * Scoped overrides that grant a specific user full view/edit access to a
 * specific employee's HILU Operativa (Sistema de Produccion) record in
 * /entrenamiento/[cedula], bypassing the normal plant-based restriction.
 * Key: user email. Value: list of employee ids (cedula) they may access.
 */
export const HILU_OPERATIVA_EDIT_OVERRIDES: Record<string, number[]> = {
    // Maria Isabel Escobar (supervisora de Calidad) -> puede ver/editar la HILU
    // de Sistemas de Produccion de Brian Stiven Sanchez Hernandez, aunque el es
    // de planta I+D+I (fuera de las plantas de Calidad/RR Moldes de Maria).
    'supervisorcalidad3@firplak.com': [1192727809],
};

/**
 * Employee ids in an administrative area that must ALSO get a HILU Sistema de
 * Produccion (Operativa) record tracked, even though their area would
 * normally exclude them from it entirely.
 */
export const EMPLEADOS_ADMINISTRATIVOS_CON_HILU_SISTEMA: number[] = [
    1192727809, // Brian Stiven Sanchez Hernandez (Coordinador de Moldes, area I+D+I)
];

export const AREAS_ADMINISTRATIVAS = [
    'Contabilidad', 'Financiera', 'Legal', 'TI',
    'Talento y Cultura', 'Negociacion y compras',
    'Mercadeo', 'Servicios', 'I+D+I', 'Logistica',
    'Comercial'
];
