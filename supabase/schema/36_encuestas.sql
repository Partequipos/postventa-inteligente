-- ═══════════════════════════════════════════════════════════════════════════════
-- MÓDULO ENCUESTAS — oportunidades mensuales + respuestas (Microsoft Forms)
-- Rol: encuestador (además de administrador)
-- Ejecutar en SQL Editor de Supabase (producción).
-- ═══════════════════════════════════════════════════════════════════════════════

-- ── Rol encuestador en perfiles ───────────────────────────────────────────────
ALTER TABLE public.perfiles DROP CONSTRAINT IF EXISTS perfiles_rol_check;
ALTER TABLE public.perfiles
  ADD CONSTRAINT perfiles_rol_check
  CHECK (rol IN (
    'administrador',
    'coordinador',
    'asesor_comercial',
    'tecnico',
    'visualizador',
    'encuestador'
  ));

-- importaciones.modulo: permitir encuestas
ALTER TABLE public.importaciones DROP CONSTRAINT IF EXISTS importaciones_modulo_check;
ALTER TABLE public.importaciones
  ADD CONSTRAINT importaciones_modulo_check
  CHECK (modulo IN ('calculadora', 'proyectados', 'cpp', 'lcc', 'encuestas'));

-- ── Oportunidades de encuesta (servicios cerrados del mes anterior) ───────────
CREATE TABLE IF NOT EXISTS public.encuesta_oportunidades (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ott                 TEXT NOT NULL,
  cliente             TEXT NOT NULL,
  tipo_servicio       TEXT,
  fecha_servicio      DATE,
  equipo              TEXT,
  marca               TEXT,
  sede                TEXT,
  telefono_contacto   TEXT,
  email               TEXT,
  nit                 TEXT,
  creado_origen       TIMESTAMPTZ,
  periodo_carga       TEXT,
  estado              TEXT NOT NULL DEFAULT 'disponible'
    CHECK (estado IN ('disponible', 'en_proceso', 'encuestada', 'no_contesta', 'descartada')),
  clave               TEXT NOT NULL,
  import_batch_id     UUID,
  encuesta_realizada_id UUID,
  activo              BOOLEAN NOT NULL DEFAULT TRUE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by          TEXT,
  updated_by          TEXT,
  CONSTRAINT uq_encuesta_oportunidades_clave UNIQUE (clave)
);

CREATE INDEX IF NOT EXISTS idx_enc_opp_activo ON public.encuesta_oportunidades (activo);
CREATE INDEX IF NOT EXISTS idx_enc_opp_estado ON public.encuesta_oportunidades (estado);
CREATE INDEX IF NOT EXISTS idx_enc_opp_ott ON public.encuesta_oportunidades (ott);
CREATE INDEX IF NOT EXISTS idx_enc_opp_cliente ON public.encuesta_oportunidades (cliente);
CREATE INDEX IF NOT EXISTS idx_enc_opp_sede ON public.encuesta_oportunidades (sede);
CREATE INDEX IF NOT EXISTS idx_enc_opp_periodo ON public.encuesta_oportunidades (periodo_carga);
CREATE INDEX IF NOT EXISTS idx_enc_opp_batch ON public.encuesta_oportunidades (import_batch_id);

COMMENT ON TABLE public.encuesta_oportunidades IS
  'Cola de encuestas disponibles (carga mensual de servicios cerrados).';

-- ── Encuestas realizadas (respuestas Microsoft Forms / Excel) ─────────────────
CREATE TABLE IF NOT EXISTS public.encuestas_realizadas (
  id                          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  forms_id                    TEXT NOT NULL,
  observaciones               TEXT,
  cliente                     TEXT,
  creado                      TIMESTAMPTZ,
  encuestado                  TEXT,
  correo_diligencia           TEXT,
  persona_encuestada          TEXT,
  descripcion                 TEXT,
  correo_responsable          TEXT,
  correo                      TEXT,
  servicio_en_instalaciones   TEXT,
  calif_comportamientos_epp   TEXT,
  uso_epp_acorde              TEXT,
  tipo_comunicacion           TEXT,
  encargado_area              TEXT,
  tiempo_solucion_oportuno    TEXT,
  solicitud_resuelta          TEXT,
  porque_tiempo_no_oportuno   TEXT,
  porque_solucion_no_oportuno TEXT,
  porque_no_resuelto          TEXT,
  otra_abierta                TEXT,
  calif_atencion_tecnico      TEXT,
  porque_atencion_menor_4     TEXT,
  porque_atencion_tecnico     TEXT,
  valor_servicio              TEXT,
  porque_valor_alto           TEXT,
  tipo_cliente                TEXT,
  nps                         NUMERIC(6, 2),
  porque_nps                  TEXT,
  respuesta                   TEXT,
  respuesta_solicitud         TEXT,
  conclusion                  TEXT,
  plan_accion                 TEXT,
  modificado                  TIMESTAMPTZ,
  tiempo_respuesta_cotizacion TEXT,
  sede                        TEXT,
  creado_por                  TEXT,
  oportunidad_id              UUID REFERENCES public.encuesta_oportunidades (id) ON DELETE SET NULL,
  clave                       TEXT NOT NULL,
  import_batch_id             UUID,
  activo                      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by                  TEXT,
  updated_by                  TEXT,
  CONSTRAINT uq_encuestas_realizadas_clave UNIQUE (clave),
  CONSTRAINT uq_encuestas_realizadas_forms_id UNIQUE (forms_id)
);

CREATE INDEX IF NOT EXISTS idx_enc_real_activo ON public.encuestas_realizadas (activo);
CREATE INDEX IF NOT EXISTS idx_enc_real_cliente ON public.encuestas_realizadas (cliente);
CREATE INDEX IF NOT EXISTS idx_enc_real_sede ON public.encuestas_realizadas (sede);
CREATE INDEX IF NOT EXISTS idx_enc_real_nps ON public.encuestas_realizadas (nps);
CREATE INDEX IF NOT EXISTS idx_enc_real_creado ON public.encuestas_realizadas (creado);
CREATE INDEX IF NOT EXISTS idx_enc_real_respuesta ON public.encuestas_realizadas (respuesta);
CREATE INDEX IF NOT EXISTS idx_enc_real_descripcion ON public.encuestas_realizadas (descripcion);
CREATE INDEX IF NOT EXISTS idx_enc_real_batch ON public.encuestas_realizadas (import_batch_id);

COMMENT ON TABLE public.encuestas_realizadas IS
  'Respuestas de encuesta (export Microsoft Forms / carga Excel).';

ALTER TABLE public.encuesta_oportunidades
  DROP CONSTRAINT IF EXISTS fk_enc_opp_realizada;
ALTER TABLE public.encuesta_oportunidades
  ADD CONSTRAINT fk_enc_opp_realizada
  FOREIGN KEY (encuesta_realizada_id)
  REFERENCES public.encuestas_realizadas (id)
  ON DELETE SET NULL;

-- ── RLS ───────────────────────────────────────────────────────────────────────
ALTER TABLE public.encuesta_oportunidades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.encuestas_realizadas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS enc_opp_select ON public.encuesta_oportunidades;
CREATE POLICY enc_opp_select ON public.encuesta_oportunidades FOR SELECT
  TO authenticated
  USING (auth_user_rol() IN ('administrador', 'encuestador'));

DROP POLICY IF EXISTS enc_opp_insert ON public.encuesta_oportunidades;
CREATE POLICY enc_opp_insert ON public.encuesta_oportunidades FOR INSERT
  TO authenticated
  WITH CHECK (auth_user_rol() IN ('administrador', 'encuestador'));

DROP POLICY IF EXISTS enc_opp_update ON public.encuesta_oportunidades;
CREATE POLICY enc_opp_update ON public.encuesta_oportunidades FOR UPDATE
  TO authenticated
  USING (auth_user_rol() IN ('administrador', 'encuestador'));

DROP POLICY IF EXISTS enc_opp_delete ON public.encuesta_oportunidades;
CREATE POLICY enc_opp_delete ON public.encuesta_oportunidades FOR DELETE
  TO authenticated
  USING (auth_user_rol() IN ('administrador'));

DROP POLICY IF EXISTS enc_real_select ON public.encuestas_realizadas;
CREATE POLICY enc_real_select ON public.encuestas_realizadas FOR SELECT
  TO authenticated
  USING (auth_user_rol() IN ('administrador', 'encuestador'));

DROP POLICY IF EXISTS enc_real_insert ON public.encuestas_realizadas;
CREATE POLICY enc_real_insert ON public.encuestas_realizadas FOR INSERT
  TO authenticated
  WITH CHECK (auth_user_rol() IN ('administrador', 'encuestador'));

DROP POLICY IF EXISTS enc_real_update ON public.encuestas_realizadas;
CREATE POLICY enc_real_update ON public.encuestas_realizadas FOR UPDATE
  TO authenticated
  USING (auth_user_rol() IN ('administrador', 'encuestador'));

DROP POLICY IF EXISTS enc_real_delete ON public.encuestas_realizadas;
CREATE POLICY enc_real_delete ON public.encuestas_realizadas FOR DELETE
  TO authenticated
  USING (auth_user_rol() IN ('administrador'));
