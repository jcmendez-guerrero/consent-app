-- Esquema completo de DermoSpa en PostgreSQL 16+ (Azure Database for PostgreSQL).
-- Es el estado final de las antiguas migraciones 0001-0008 de Azure SQL, que quedan en la
-- etiqueta git `pre-postgres`. Las columnas JSON son `text` (no `jsonb`): el contenido firmado
-- se conserva byte a byte; solo se exige que sea un objeto o un array JSON.

CREATE TABLE clientes (
    id                  varchar(40)     NOT NULL PRIMARY KEY,
    nombre_apellidos    varchar(200)    NOT NULL,
    dni_nie             varchar(20)     NOT NULL,
    telefono            varchar(30)     NOT NULL,
    email               varchar(200)    NULL,
    creado_en           timestamptz(3)  NOT NULL DEFAULT now(),
    actualizado_en      timestamptz(3)  NOT NULL DEFAULT now()
);

-- El DNI/NIE es único sin distinguir mayúsculas (SQL Server lo hacía por su intercalación).
CREATE UNIQUE INDEX ux_clientes_dni_nie ON clientes (upper(dni_nie));
CREATE INDEX ix_clientes_nombre ON clientes (nombre_apellidos);

CREATE TABLE mascotas (
    id                          varchar(40)     NOT NULL PRIMARY KEY,
    cliente_id                  varchar(40)     NOT NULL,
    nombre                      varchar(100)    NOT NULL,
    especie                     varchar(30)     NULL DEFAULT 'perro',
    raza                        varchar(100)    NULL,
    edad                        numeric(4, 1)   NULL,
    peso_aprox_kg               numeric(5, 2)   NULL,
    microchip                   varchar(40)     NULL,
    observaciones_generales     varchar(1000)   NULL,
    creado_en                   timestamptz(3)  NOT NULL DEFAULT now(),
    actualizado_en              timestamptz(3)  NOT NULL DEFAULT now(),
    CONSTRAINT fk_mascotas_cliente FOREIGN KEY (cliente_id) REFERENCES clientes (id) ON DELETE CASCADE
);

CREATE INDEX ix_mascotas_cliente_id ON mascotas (cliente_id);
CREATE INDEX ix_mascotas_microchip ON mascotas (microchip) WHERE microchip IS NOT NULL;
CREATE INDEX ix_mascotas_nombre ON mascotas (nombre);

CREATE TABLE consentimientos (
    id                              varchar(40)     NOT NULL PRIMARY KEY,
    cliente_id                      varchar(40)     NOT NULL,
    mascota_id                      varchar(40)     NOT NULL,
    fecha                           timestamptz(3)  NOT NULL,
    firma_tipo                      varchar(10)     NOT NULL
        CONSTRAINT ck_consentimientos_firma_tipo CHECK (firma_tipo IN ('digital', 'papel')),
    firma                           text            NULL,
    firma_tienda                    text            NULL,
    clausulas_respuestas            text            NOT NULL DEFAULT '{}'
        CONSTRAINT ck_consentimientos_clausulas_json
        CHECK (clausulas_respuestas IS JSON OBJECT OR clausulas_respuestas IS JSON ARRAY),
    estado                          varchar(12)     NOT NULL
        CONSTRAINT ck_consentimientos_estado CHECK (estado IN ('aceptado', 'rechazado')),
    condiciones_preexistentes       text            NOT NULL DEFAULT '[]'
        CONSTRAINT ck_consentimientos_condiciones_json
        CHECK (condiciones_preexistentes IS JSON OBJECT OR condiciones_preexistentes IS JSON ARRAY),
    condiciones_preexistentes_otras varchar(500)    NULL,
    autoriza_fotos                  boolean         NOT NULL DEFAULT FALSE,
    autoriza_comunicaciones         boolean         NOT NULL DEFAULT FALSE,
    legal_version                   varchar(40)     NOT NULL,
    legal_hash                      char(64)        NOT NULL,
    revocado                        timestamptz(3)  NULL,
    creado_por                      varchar(200)    NULL,
    creado_en                       timestamptz(3)  NOT NULL DEFAULT now(),
    consent_blob_path               varchar(500)    NULL,
    formato_aceptacion              varchar(10)     NOT NULL DEFAULT 'clausulas'
        CONSTRAINT ck_consentimientos_formato CHECK (formato_aceptacion IN ('clausulas', 'bloques')),
    legal_hashes                    text            NULL
        CONSTRAINT ck_consentimientos_legal_hashes
        CHECK (legal_hashes IS JSON OBJECT OR legal_hashes IS JSON ARRAY),
    firma_sesion_id                 varchar(40)     NULL,
    firma_grupo_id                  varchar(40)     NULL,
    CONSTRAINT fk_consentimientos_cliente FOREIGN KEY (cliente_id) REFERENCES clientes (id),
    CONSTRAINT fk_consentimientos_mascota FOREIGN KEY (mascota_id) REFERENCES mascotas (id)
);

CREATE INDEX ix_consentimientos_mascota_id ON consentimientos (mascota_id, fecha DESC);
CREATE INDEX ix_consentimientos_cliente_id ON consentimientos (cliente_id);

CREATE TABLE visitas (
    id                              varchar(40)     NOT NULL PRIMARY KEY,
    mascota_id                      varchar(40)     NOT NULL,
    fecha                           date            NOT NULL,
    estado                          varchar(12)     NOT NULL
        CONSTRAINT ck_visitas_estado CHECK (estado IN ('ingresada', 'entregada')),
    servicios                       text            NOT NULL DEFAULT '[]'
        CONSTRAINT ck_visitas_servicios_json
        CHECK (servicios IS JSON OBJECT OR servicios IS JSON ARRAY),
    tratamiento                     varchar(500)    NULL,
    precio                          numeric(8, 2)   NULL,
    hallazgos_ingreso               text            NOT NULL DEFAULT '[]'
        CONSTRAINT ck_visitas_hallazgos_ingreso_json
        CHECK (hallazgos_ingreso IS JSON OBJECT OR hallazgos_ingreso IS JSON ARRAY),
    hallazgos_entrega               text            NOT NULL DEFAULT '[]'
        CONSTRAINT ck_visitas_hallazgos_entrega_json
        CHECK (hallazgos_entrega IS JSON OBJECT OR hallazgos_entrega IS JSON ARRAY),
    notas_ingreso                   varchar(2000)   NULL,
    hora_ingreso                    char(5)         NULL,
    clausulas_respuesta_condiciones varchar(10)     NULL
        CONSTRAINT ck_visitas_clausulas_resp CHECK (clausulas_respuesta_condiciones IN ('acepta', 'rechaza')),
    firma_ingreso_tipo              varchar(10)     NULL
        CONSTRAINT ck_visitas_firma_ingreso_tipo CHECK (firma_ingreso_tipo IN ('digital', 'papel')),
    firma_ingreso_data              text            NULL,
    firma_tienda_ingreso            text            NULL,
    autoriza_fotos_redes            boolean         NOT NULL DEFAULT FALSE,
    cuidados_checklist              text            NOT NULL DEFAULT '[]'
        CONSTRAINT ck_visitas_cuidados_json
        CHECK (cuidados_checklist IS JSON OBJECT OR cuidados_checklist IS JSON ARRAY),
    notas_cuidado_entrega           varchar(2000)   NULL,
    hora_aviso_listo                char(5)         NULL,
    hora_recogida                   char(5)         NULL,
    recargo_por_demora              numeric(6, 2)   NOT NULL DEFAULT 0,
    comportamiento_chips            text            NOT NULL DEFAULT '[]'
        CONSTRAINT ck_visitas_comportamiento_json
        CHECK (comportamiento_chips IS JSON OBJECT OR comportamiento_chips IS JSON ARRAY),
    comportamiento_notas            varchar(2000)   NULL,
    firma_entrega_tipo              varchar(10)     NULL
        CONSTRAINT ck_visitas_firma_entrega_tipo CHECK (firma_entrega_tipo IN ('digital', 'papel')),
    firma_entrega_data              text            NULL,
    firma_tienda_entrega            text            NULL,
    creado_por                      varchar(200)    NULL,
    creado_en                       timestamptz(3)  NOT NULL DEFAULT now(),
    actualizado_en                  timestamptz(3)  NOT NULL DEFAULT now(),
    condiciones_version             varchar(40)     NULL,
    condiciones_hash                char(64)        NULL,
    condiciones_con_recargos        boolean         NOT NULL DEFAULT FALSE,
    duracion_estimada_min           integer         NULL
        CONSTRAINT ck_visitas_duracion_estimada CHECK (duracion_estimada_min > 0),
    comportamiento_declarado        boolean         NOT NULL DEFAULT FALSE,
    hora_inicio_servicio            char(5)         NULL,
    parasitos_detectados            boolean         NOT NULL DEFAULT FALSE,
    parasitos_decision              varchar(20)     NULL
        CONSTRAINT ck_visitas_parasitos_decision
        CHECK (parasitos_decision IN ('tratamiento', 'detener', 'continuar_normal')),
    parasitos_motivo                varchar(500)    NULL,
    interrumpida                    boolean         NOT NULL DEFAULT FALSE,
    interrupcion_causa              varchar(20)     NULL
        CONSTRAINT ck_visitas_interrupcion_causa CHECK (interrupcion_causa IN ('comportamiento', 'parasitos')),
    interrupcion_motivo             varchar(500)    NULL,
    hora_interrupcion               char(5)         NULL,
    importe_retenido                numeric(8, 2)   NULL,
    firma_grupo_id                  varchar(40)     NULL,
    firma_unica_hash                char(64)        NULL,
    CONSTRAINT fk_visitas_mascota FOREIGN KEY (mascota_id) REFERENCES mascotas (id) ON DELETE CASCADE
);

CREATE INDEX ix_visitas_mascota_id ON visitas (mascota_id, fecha DESC);
CREATE INDEX ix_visitas_estado ON visitas (estado);
CREATE INDEX ix_visitas_fecha ON visitas (fecha DESC);

CREATE TABLE tratamientos (
    id              varchar(40)     NOT NULL PRIMARY KEY,
    mascota_id      varchar(40)     NOT NULL,
    visita_id       varchar(40)     NULL,
    fecha           date            NOT NULL,
    tipo_servicio   varchar(200)    NOT NULL,
    personal        varchar(200)    NULL,
    notas           varchar(2000)   NULL,
    fuente          varchar(10)     NOT NULL
        CONSTRAINT ck_tratamientos_fuente CHECK (fuente IN ('ingreso', 'entrega')),
    creado_en       timestamptz(3)  NOT NULL DEFAULT now(),
    CONSTRAINT fk_tratamientos_mascota FOREIGN KEY (mascota_id) REFERENCES mascotas (id) ON DELETE CASCADE,
    CONSTRAINT fk_tratamientos_visita FOREIGN KEY (visita_id) REFERENCES visitas (id)
);

CREATE INDEX ix_tratamientos_mascota_id ON tratamientos (mascota_id, fecha DESC);

CREATE TABLE visita_contactos (
    id          varchar(40)     NOT NULL PRIMARY KEY,
    visita_id   varchar(40)     NOT NULL
        CONSTRAINT fk_visita_contactos_visita REFERENCES visitas (id) ON DELETE CASCADE,
    motivo      varchar(20)     NOT NULL
        CONSTRAINT ck_visita_contactos_motivo CHECK (motivo IN ('manipulacion', 'parasitos', 'otro')),
    canal       varchar(20)     NOT NULL
        CONSTRAINT ck_visita_contactos_canal CHECK (canal IN ('presencial', 'telefono', 'mensaje')),
    fecha_hora  timestamptz(3)  NOT NULL,
    persona     varchar(200)    NOT NULL,
    resultado   varchar(20)     NOT NULL
        CONSTRAINT ck_visita_contactos_resultado
        CHECK (resultado IN ('informado', 'acepta', 'rechaza', 'no_localizado')),
    nota        varchar(500)    NULL,
    creado_en   timestamptz(3)  NOT NULL DEFAULT now()
);

CREATE INDEX ix_visita_contactos_visita_id ON visita_contactos (visita_id, fecha_hora);

CREATE TABLE visita_cargos (
    id                  varchar(40)     NOT NULL PRIMARY KEY,
    visita_id           varchar(40)     NOT NULL
        CONSTRAINT fk_visita_cargos_visita REFERENCES visitas (id) ON DELETE CASCADE,
    tipo                varchar(20)     NOT NULL
        CONSTRAINT ck_visita_cargos_tipo CHECK (tipo IN ('manipulacion', 'tratamiento', 'parasitos')),
    descripcion         varchar(500)    NOT NULL,
    importe             numeric(8, 2)   NOT NULL
        CONSTRAINT ck_visita_cargos_importe CHECK (importe >= 0),
    origen              varchar(30)     NULL
        CONSTRAINT ck_visita_cargos_origen CHECK (origen IN ('tutor', 'veterinario_centro', 'veterinario_mascota')),
    receta_referencia   varchar(100)    NULL,
    respuesta           varchar(20)     NOT NULL
        CONSTRAINT ck_visita_cargos_respuesta
        CHECK (respuesta IN ('acordado_ingreso', 'aceptado', 'rechazado', 'no_localizado')),
    contacto_id         varchar(40)     NULL
        CONSTRAINT fk_visita_cargos_contacto REFERENCES visita_contactos (id),
    creado_por          varchar(200)    NULL,
    creado_en           timestamptz(3)  NOT NULL DEFAULT now()
);

-- Un solo recargo de manipulación por visita.
CREATE UNIQUE INDEX ux_visita_cargos_manipulacion ON visita_cargos (visita_id) WHERE tipo = 'manipulacion';
CREATE INDEX ix_visita_cargos_visita_id ON visita_cargos (visita_id);

CREATE TABLE sesiones_firma (
    id              varchar(40)     NOT NULL PRIMARY KEY,
    token_hash      char(64)        NOT NULL,
    tipo            varchar(20)     NOT NULL
        CONSTRAINT ck_sesiones_firma_tipo
        CHECK (tipo IN ('consentimiento', 'ingreso', 'entrega', 'ingreso_combinado')),
    estado          varchar(12)     NOT NULL
        CONSTRAINT ck_sesiones_firma_estado
        CHECK (estado IN ('esperando', 'conectada', 'firmada', 'expirada', 'cancelada')),
    payload         text            NULL,
    resultado       text            NULL,
    dispositivo     varchar(200)    NULL,
    creado_por      varchar(200)    NOT NULL,
    creado_en       timestamptz(3)  NOT NULL,
    actualizado_en  timestamptz(3)  NOT NULL,
    expira_en       timestamptz(3)  NOT NULL
);

CREATE UNIQUE INDEX ux_sesiones_firma_token_hash ON sesiones_firma (token_hash);
