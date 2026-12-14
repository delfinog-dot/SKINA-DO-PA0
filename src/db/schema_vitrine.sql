-- ============================================================================
-- VITRA | SKINA DO PÃO
-- schema_vitrine.sql — Modelo Relacional Exclusivo da Vitrine (3FN / PostgreSQL)
-- Escopo: Usuários, Catálogo de Vitrine, Saldo Atual, Conferências Digitadas,
--         Alertas de Reposição e Reposições de Vitrine (com RLS + Realtime).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 1. TABELAS NORMALIZADAS DA VITRINE (6 TABELAS)
-- ============================================================================

-- 1) Usuários operacionais vinculados ao Supabase Auth
CREATE TABLE IF NOT EXISTS public.usuarios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE REFERENCES auth.users (id) ON DELETE CASCADE,
  nome TEXT NOT NULL CHECK (btrim(nome) <> ''),
  papel TEXT NOT NULL CHECK (papel IN ('gestao', 'balcao', 'producao')),
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_usuarios_auth_user_id
  ON public.usuarios (auth_user_id);

-- 2) Catálogo de produtos expostos na vitrine
CREATE TABLE IF NOT EXISTS public.produtos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo_referencia TEXT NOT NULL UNIQUE CHECK (
    btrim(codigo_referencia) <> '' AND btrim(codigo_referencia) <> '99'
  ),
  nome TEXT NOT NULL CHECK (btrim(nome) <> ''),
  categoria TEXT NOT NULL CHECK (
    categoria IN (
      'panificacao',
      'salgados_terceirizados',
      'bolos_confeitaria',
      'bebidas',
      'tapioca_lanches',
      'frios',
      'outros'
    )
  ),
  origem TEXT NOT NULL CHECK (
    origem IN ('producao_propria', 'terceirizado', 'revenda')
  ),
  unidade_controle TEXT NOT NULL DEFAULT 'unidade' CHECK (
    unidade_controle IN ('unidade', 'bandeja', 'duzia', 'kg')
  ),
  capacidade_bandeja INTEGER,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_produtos_bandeja_apenas_paes_proprios CHECK (
    (
      unidade_controle = 'unidade'
      OR (
        unidade_controle IN ('bandeja', 'kg')
        AND categoria = 'panificacao'
        AND origem = 'producao_propria'
      )
    )
    AND (
      capacidade_bandeja IS NULL
      OR (
        categoria = 'panificacao'
        AND origem = 'producao_propria'
        AND capacidade_bandeja >= 1
        AND capacidade_bandeja <= 120
      )
    )
  )
);

-- Migração idempotente para bases existentes:
-- 1) Expande CHECK de public.produtos.categoria para suportar 'tapioca_lanches' e 'frios' sem reclassificar para 'outros';
-- 2) Libera NULL em capacidade_bandeja, limpa valores residuais fora de produção própria de pães e aplica a constraint.
DO $$
DECLARE
  r RECORD;
  rc RECORD;
BEGIN
  FOR rc IN
    SELECT c.conname
    FROM pg_constraint c
    WHERE c.conrelid = 'public.produtos'::regclass
      AND c.contype = 'c'
      AND c.conname <> 'chk_produtos_bandeja_apenas_paes_proprios'
      AND c.conname <> 'chk_produtos_categoria_setores'
      AND pg_get_constraintdef(c.oid) ILIKE '%salgados_terceirizados%'
  LOOP
    EXECUTE format('ALTER TABLE public.produtos DROP CONSTRAINT IF EXISTS %I', rc.conname);
  END LOOP;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.produtos'::regclass
      AND conname = 'chk_produtos_categoria_setores'
  ) THEN
    ALTER TABLE public.produtos
      ADD CONSTRAINT chk_produtos_categoria_setores CHECK (
        categoria IN (
          'panificacao',
          'salgados_terceirizados',
          'bolos_confeitaria',
          'bebidas',
          'tapioca_lanches',
          'frios',
          'outros'
        )
      );
  END IF;

  ALTER TABLE public.produtos
    ALTER COLUMN capacidade_bandeja DROP NOT NULL,
    ALTER COLUMN capacidade_bandeja DROP DEFAULT;

  FOR r IN
    SELECT c.conname
    FROM pg_constraint c
    WHERE c.conrelid = 'public.produtos'::regclass
      AND c.contype = 'c'
      AND c.conname <> 'chk_produtos_bandeja_apenas_paes_proprios'
      AND pg_get_constraintdef(c.oid) ILIKE '%capacidade_bandeja%'
  LOOP
    EXECUTE format('ALTER TABLE public.produtos DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;

  UPDATE public.produtos
  SET
    unidade_controle = CASE
      WHEN categoria = 'panificacao'
        AND origem = 'producao_propria'
        AND unidade_controle IN ('unidade', 'bandeja', 'kg')
        THEN unidade_controle
      ELSE 'unidade'
    END,
    capacidade_bandeja = CASE
      WHEN categoria = 'panificacao'
        AND origem = 'producao_propria'
        AND capacidade_bandeja IS NOT NULL
        AND capacidade_bandeja >= 1
        THEN LEAST(capacidade_bandeja, 120)
      ELSE NULL
    END
  WHERE
    (
      NOT (categoria = 'panificacao' AND origem = 'producao_propria')
      AND (capacidade_bandeja IS NOT NULL OR unidade_controle <> 'unidade')
    )
    OR unidade_controle = 'duzia'
    OR (
      capacidade_bandeja IS NOT NULL
      AND (capacidade_bandeja < 1 OR capacidade_bandeja > 120)
    );

  ALTER TABLE public.produtos
    DROP CONSTRAINT IF EXISTS chk_produtos_bandeja_apenas_paes_proprios;

  ALTER TABLE public.produtos
    ADD CONSTRAINT chk_produtos_bandeja_apenas_paes_proprios CHECK (
      (
        unidade_controle = 'unidade'
        OR (
          unidade_controle IN ('bandeja', 'kg')
          AND categoria = 'panificacao'
          AND origem = 'producao_propria'
        )
      )
      AND (
        capacidade_bandeja IS NULL
        OR (
          categoria = 'panificacao'
          AND origem = 'producao_propria'
          AND capacidade_bandeja >= 1
          AND capacidade_bandeja <= 120
        )
      )
    );
END
$$;

CREATE INDEX IF NOT EXISTS idx_produtos_categoria_ativo
  ON public.produtos (categoria)
  WHERE ativo = TRUE;

-- 3) Saldo atual e metas da vitrine (relação 1:1 com produtos)
CREATE TABLE IF NOT EXISTS public.estoque_vitrine (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  produto_id UUID NOT NULL UNIQUE REFERENCES public.produtos (id) ON DELETE CASCADE,
  saldo_atual INTEGER NOT NULL DEFAULT 0 CHECK (saldo_atual >= 0 AND saldo_atual <= 120),
  estoque_minimo INTEGER NOT NULL DEFAULT 0 CHECK (estoque_minimo >= 0 AND estoque_minimo <= 120),
  estoque_ideal INTEGER NOT NULL DEFAULT 1 CHECK (
    estoque_ideal > 0 AND estoque_ideal <= 120 AND estoque_ideal > estoque_minimo
  ),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4) Histórico de conferências/contagens digitadas na vitrine
CREATE TABLE IF NOT EXISTS public.conferencias_vitrine (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  produto_id UUID NOT NULL REFERENCES public.produtos (id) ON DELETE CASCADE,
  usuario_id UUID NOT NULL REFERENCES public.usuarios (id) ON DELETE RESTRICT,
  quantidade_digitada INTEGER NOT NULL CHECK (
    quantidade_digitada >= 0 AND quantidade_digitada <= 120
  ),
  saldo_anterior INTEGER NOT NULL CHECK (
    saldo_anterior >= 0 AND saldo_anterior <= 120
  ),
  diferenca INTEGER NOT NULL CHECK (diferenca = quantidade_digitada - saldo_anterior),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_conferencia_sem_data_futura CHECK (
    criado_em <= NOW() + INTERVAL '15 minutes'
  )
);

CREATE INDEX IF NOT EXISTS idx_conferencias_produto_criado_em
  ON public.conferencias_vitrine (produto_id, criado_em DESC);

-- 5) Alertas de reposição da vitrine (máximo de 1 alerta aberto por produto)
CREATE TABLE IF NOT EXISTS public.alertas_reposicao (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  produto_id UUID NOT NULL REFERENCES public.produtos (id) ON DELETE CASCADE,
  nivel TEXT NOT NULL CHECK (nivel IN ('atencao', 'critico')),
  status TEXT NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto', 'resolvido')),
  aberto_por UUID REFERENCES public.usuarios (id) ON DELETE SET NULL,
  resolvido_por UUID REFERENCES public.usuarios (id) ON DELETE SET NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolvido_em TIMESTAMPTZ,
  CONSTRAINT chk_alerta_resolucao_consistente CHECK (
    (status = 'resolvido') = (resolvido_em IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_alerta_ativo_unico
  ON public.alertas_reposicao (produto_id)
  WHERE status = 'aberto';

CREATE INDEX IF NOT EXISTS idx_alertas_status_criado_em
  ON public.alertas_reposicao (status, criado_em DESC);

-- 6) Histórico de reposições confirmadas na vitrine
CREATE TABLE IF NOT EXISTS public.reposicoes_vitrine (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  produto_id UUID NOT NULL REFERENCES public.produtos (id) ON DELETE CASCADE,
  alerta_id UUID REFERENCES public.alertas_reposicao (id) ON DELETE SET NULL,
  usuario_id UUID NOT NULL REFERENCES public.usuarios (id) ON DELETE RESTRICT,
  quantidade_reposta INTEGER NOT NULL CHECK (
    quantidade_reposta > 0 AND quantidade_reposta <= 120
  ),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reposicoes_produto_criado_em
  ON public.reposicoes_vitrine (produto_id, criado_em DESC);

-- Migração idempotente para aplicar teto unificado <= 120 e bloqueio de data futura em bases existentes
DO $$
BEGIN
  UPDATE public.estoque_vitrine
  SET
    saldo_atual = LEAST(GREATEST(saldo_atual, 0), 120),
    estoque_ideal = LEAST(GREATEST(estoque_ideal, 1), 120),
    estoque_minimo = LEAST(GREATEST(estoque_minimo, 0), LEAST(GREATEST(estoque_ideal, 1), 120) - 1)
  WHERE
    saldo_atual > 120
    OR estoque_ideal > 120
    OR estoque_minimo >= LEAST(GREATEST(estoque_ideal, 1), 120);

  ALTER TABLE public.estoque_vitrine
    DROP CONSTRAINT IF EXISTS chk_estoque_vitrine_teto_9999,
    DROP CONSTRAINT IF EXISTS chk_estoque_vitrine_teto_120;

  ALTER TABLE public.estoque_vitrine
    ADD CONSTRAINT chk_estoque_vitrine_teto_120 CHECK (
      saldo_atual BETWEEN 0 AND 120
      AND estoque_minimo BETWEEN 0 AND 120
      AND estoque_ideal BETWEEN 1 AND 120
    );

  ALTER TABLE public.conferencias_vitrine
    DROP CONSTRAINT IF EXISTS chk_conferencias_vitrine_teto_9999,
    DROP CONSTRAINT IF EXISTS chk_conferencias_vitrine_teto_120;

  ALTER TABLE public.conferencias_vitrine
    ADD CONSTRAINT chk_conferencias_vitrine_teto_120 CHECK (
      quantidade_digitada BETWEEN 0 AND 120
      AND saldo_anterior BETWEEN 0 AND 120
    ) NOT VALID;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.conferencias_vitrine'::regclass
      AND conname = 'chk_conferencia_sem_data_futura'
  ) THEN
    ALTER TABLE public.conferencias_vitrine
      ADD CONSTRAINT chk_conferencia_sem_data_futura CHECK (
        criado_em <= NOW() + INTERVAL '15 minutes'
      ) NOT VALID;
    ALTER TABLE public.conferencias_vitrine
      VALIDATE CONSTRAINT chk_conferencia_sem_data_futura;
  END IF;

  ALTER TABLE public.reposicoes_vitrine
    DROP CONSTRAINT IF EXISTS chk_reposicoes_vitrine_teto_9999,
    DROP CONSTRAINT IF EXISTS chk_reposicoes_vitrine_teto_120;

  ALTER TABLE public.reposicoes_vitrine
    ADD CONSTRAINT chk_reposicoes_vitrine_teto_120 CHECK (
      quantidade_reposta BETWEEN 1 AND 120
    ) NOT VALID;
END
$$;

-- ============================================================================
-- 2. FUNÇÕES AUXILIARES DE AUTORIZAÇÃO SEM RECURSÃO DE RLS
--    (SECURITY DEFINER + search_path fixo evita recursão em public.usuarios)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.vitra_usuario_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.id
  FROM public.usuarios u
  WHERE u.auth_user_id = auth.uid()
    AND u.ativo = TRUE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.vitra_eh_equipe()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.usuarios u
    WHERE u.auth_user_id = auth.uid()
      AND u.ativo = TRUE
      AND u.papel IN ('gestao', 'balcao', 'producao')
  );
$$;

CREATE OR REPLACE FUNCTION public.vitra_eh_gestao()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.usuarios u
    WHERE u.auth_user_id = auth.uid()
      AND u.ativo = TRUE
      AND u.papel = 'gestao'
  );
$$;

-- Defaults convenientes para rastreabilidade automática em inserções autenticadas
ALTER TABLE public.conferencias_vitrine
  ALTER COLUMN usuario_id SET DEFAULT public.vitra_usuario_id();

ALTER TABLE public.alertas_reposicao
  ALTER COLUMN aberto_por SET DEFAULT public.vitra_usuario_id();

ALTER TABLE public.reposicoes_vitrine
  ALTER COLUMN usuario_id SET DEFAULT public.vitra_usuario_id();

-- ============================================================================
-- 3. REVOGAÇÃO DE ACESSO ANÔNIMO (anon) E PRIVILÉGIOS MÍNIMOS
-- ============================================================================

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon;

ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon;

REVOKE ALL ON FUNCTION public.vitra_usuario_id() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.vitra_eh_equipe() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.vitra_eh_gestao() FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.vitra_usuario_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.vitra_eh_equipe() TO authenticated;
GRANT EXECUTE ON FUNCTION public.vitra_eh_gestao() TO authenticated;

-- ============================================================================
-- 4. ROW LEVEL SECURITY (RLS) NAS 6 TABELAS
-- ============================================================================

ALTER TABLE public.usuarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.produtos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.estoque_vitrine ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conferencias_vitrine ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alertas_reposicao ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reposicoes_vitrine ENABLE ROW LEVEL SECURITY;

-- Políticas: public.usuarios
DROP POLICY IF EXISTS usuarios_select_equipe ON public.usuarios;
CREATE POLICY usuarios_select_equipe ON public.usuarios
  FOR SELECT TO authenticated
  USING (auth_user_id = auth.uid() OR public.vitra_eh_equipe());

DROP POLICY IF EXISTS usuarios_insert_gestao ON public.usuarios;
CREATE POLICY usuarios_insert_gestao ON public.usuarios
  FOR INSERT TO authenticated
  WITH CHECK (public.vitra_eh_gestao());

DROP POLICY IF EXISTS usuarios_update_gestao ON public.usuarios;
CREATE POLICY usuarios_update_gestao ON public.usuarios
  FOR UPDATE TO authenticated
  USING (public.vitra_eh_gestao())
  WITH CHECK (public.vitra_eh_gestao());

DROP POLICY IF EXISTS usuarios_delete_gestao ON public.usuarios;
CREATE POLICY usuarios_delete_gestao ON public.usuarios
  FOR DELETE TO authenticated
  USING (public.vitra_eh_gestao());

-- Políticas: public.produtos (leitura pela equipe; gestão do catálogo pela gestão)
DROP POLICY IF EXISTS produtos_select_equipe ON public.produtos;
CREATE POLICY produtos_select_equipe ON public.produtos
  FOR SELECT TO authenticated
  USING (public.vitra_eh_equipe());

DROP POLICY IF EXISTS produtos_insert_gestao ON public.produtos;
CREATE POLICY produtos_insert_gestao ON public.produtos
  FOR INSERT TO authenticated
  WITH CHECK (public.vitra_eh_gestao());

DROP POLICY IF EXISTS produtos_update_gestao ON public.produtos;
CREATE POLICY produtos_update_gestao ON public.produtos
  FOR UPDATE TO authenticated
  USING (public.vitra_eh_gestao())
  WITH CHECK (public.vitra_eh_gestao());

DROP POLICY IF EXISTS produtos_delete_gestao ON public.produtos;
CREATE POLICY produtos_delete_gestao ON public.produtos
  FOR DELETE TO authenticated
  USING (public.vitra_eh_gestao());

-- Políticas: public.estoque_vitrine
DROP POLICY IF EXISTS estoque_vitrine_select_equipe ON public.estoque_vitrine;
CREATE POLICY estoque_vitrine_select_equipe ON public.estoque_vitrine
  FOR SELECT TO authenticated
  USING (public.vitra_eh_equipe());

DROP POLICY IF EXISTS estoque_vitrine_insert_gestao ON public.estoque_vitrine;
CREATE POLICY estoque_vitrine_insert_gestao ON public.estoque_vitrine
  FOR INSERT TO authenticated
  WITH CHECK (public.vitra_eh_gestao());

DROP POLICY IF EXISTS estoque_vitrine_update_equipe ON public.estoque_vitrine;
CREATE POLICY estoque_vitrine_update_equipe ON public.estoque_vitrine
  FOR UPDATE TO authenticated
  USING (public.vitra_eh_equipe())
  WITH CHECK (public.vitra_eh_equipe());

DROP POLICY IF EXISTS estoque_vitrine_delete_gestao ON public.estoque_vitrine;
CREATE POLICY estoque_vitrine_delete_gestao ON public.estoque_vitrine
  FOR DELETE TO authenticated
  USING (public.vitra_eh_gestao());

-- Garante no banco que apenas 'gestao' possa alterar estoque_minimo e estoque_ideal,
-- mantendo liberada a atualização de saldo_atual pela equipe em contagens e reposições.
CREATE OR REPLACE FUNCTION public.vitra_proteger_parametros_estoque()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (
    NEW.estoque_minimo IS DISTINCT FROM OLD.estoque_minimo
    OR NEW.estoque_ideal IS DISTINCT FROM OLD.estoque_ideal
    OR NEW.produto_id IS DISTINCT FROM OLD.produto_id
  ) AND NOT public.vitra_eh_gestao() THEN
    RAISE EXCEPTION 'Apenas o perfil gestao pode alterar metas e parâmetros do catálogo.';
  END IF;

  IF NEW.estoque_minimo < 0 OR NEW.estoque_minimo >= NEW.estoque_ideal THEN
    RAISE EXCEPTION 'O estoque mínimo deve ser maior ou igual a zero e menor que a meta ideal.';
  END IF;

  IF NEW.saldo_atual < 0 OR NEW.saldo_atual > 120
     OR NEW.estoque_minimo > 120
     OR NEW.estoque_ideal < 1 OR NEW.estoque_ideal > 120 THEN
    RAISE EXCEPTION 'Os parâmetros e o saldo da vitrine devem respeitar o teto máximo de 120.';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.vitra_proteger_parametros_estoque() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vitra_proteger_parametros_estoque() TO authenticated;

DROP TRIGGER IF EXISTS trg_proteger_parametros_estoque ON public.estoque_vitrine;
CREATE TRIGGER trg_proteger_parametros_estoque
  BEFORE INSERT OR UPDATE ON public.estoque_vitrine
  FOR EACH ROW
  EXECUTE FUNCTION public.vitra_proteger_parametros_estoque();

-- Políticas: public.conferencias_vitrine (histórico imutável da equipe)
REVOKE UPDATE, DELETE ON public.conferencias_vitrine FROM authenticated;

DROP POLICY IF EXISTS conferencias_vitrine_select_equipe ON public.conferencias_vitrine;
CREATE POLICY conferencias_vitrine_select_equipe ON public.conferencias_vitrine
  FOR SELECT TO authenticated
  USING (public.vitra_eh_equipe());

DROP POLICY IF EXISTS conferencias_vitrine_insert_equipe ON public.conferencias_vitrine;
CREATE POLICY conferencias_vitrine_insert_equipe ON public.conferencias_vitrine
  FOR INSERT TO authenticated
  WITH CHECK (
    public.vitra_eh_equipe()
    AND usuario_id = public.vitra_usuario_id()
  );

-- Políticas: public.alertas_reposicao
DROP POLICY IF EXISTS alertas_reposicao_select_equipe ON public.alertas_reposicao;
CREATE POLICY alertas_reposicao_select_equipe ON public.alertas_reposicao
  FOR SELECT TO authenticated
  USING (public.vitra_eh_equipe());

DROP POLICY IF EXISTS alertas_reposicao_insert_equipe ON public.alertas_reposicao;
CREATE POLICY alertas_reposicao_insert_equipe ON public.alertas_reposicao
  FOR INSERT TO authenticated
  WITH CHECK (
    public.vitra_eh_equipe()
    AND (aberto_por IS NULL OR aberto_por = public.vitra_usuario_id())
  );

DROP POLICY IF EXISTS alertas_reposicao_update_equipe ON public.alertas_reposicao;
CREATE POLICY alertas_reposicao_update_equipe ON public.alertas_reposicao
  FOR UPDATE TO authenticated
  USING (public.vitra_eh_equipe())
  WITH CHECK (public.vitra_eh_equipe());

-- Protege campos imutáveis e rastreabilidade de auditoria em public.alertas_reposicao
CREATE OR REPLACE FUNCTION public.vitra_proteger_auditoria_alertas()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.produto_id IS DISTINCT FROM OLD.produto_id
     OR NEW.aberto_por IS DISTINCT FROM OLD.aberto_por
     OR NEW.criado_em IS DISTINCT FROM OLD.criado_em THEN
    RAISE EXCEPTION 'Não é permitido alterar campos imutáveis de auditoria do alerta.';
  END IF;

  IF OLD.status = 'resolvido' AND NEW.status <> 'resolvido' THEN
    RAISE EXCEPTION 'Um alerta resolvido não pode ser reaberto; registre um novo alerta.';
  END IF;

  IF NEW.status = 'resolvido' AND OLD.status <> 'resolvido' THEN
    NEW.resolvido_por := COALESCE(public.vitra_usuario_id(), NEW.resolvido_por);
    NEW.resolvido_em := COALESCE(NEW.resolvido_em, NOW());
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.vitra_proteger_auditoria_alertas() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vitra_proteger_auditoria_alertas() TO authenticated;

DROP TRIGGER IF EXISTS trg_proteger_auditoria_alertas ON public.alertas_reposicao;
CREATE TRIGGER trg_proteger_auditoria_alertas
  BEFORE UPDATE ON public.alertas_reposicao
  FOR EACH ROW
  EXECUTE FUNCTION public.vitra_proteger_auditoria_alertas();

DROP POLICY IF EXISTS alertas_reposicao_delete_gestao ON public.alertas_reposicao;
CREATE POLICY alertas_reposicao_delete_gestao ON public.alertas_reposicao
  FOR DELETE TO authenticated
  USING (public.vitra_eh_gestao());

-- Políticas: public.reposicoes_vitrine (histórico imutável da equipe)
REVOKE UPDATE, DELETE ON public.reposicoes_vitrine FROM authenticated;

DROP POLICY IF EXISTS reposicoes_vitrine_select_equipe ON public.reposicoes_vitrine;
CREATE POLICY reposicoes_vitrine_select_equipe ON public.reposicoes_vitrine
  FOR SELECT TO authenticated
  USING (public.vitra_eh_equipe());

DROP POLICY IF EXISTS reposicoes_vitrine_insert_equipe ON public.reposicoes_vitrine;
CREATE POLICY reposicoes_vitrine_insert_equipe ON public.reposicoes_vitrine
  FOR INSERT TO authenticated
  WITH CHECK (
    public.vitra_eh_equipe()
    AND usuario_id = public.vitra_usuario_id()
  );

-- ============================================================================
-- 5. SUPABASE REALTIME EM produtos, estoque_vitrine E alertas_reposicao
-- ============================================================================

ALTER TABLE public.produtos REPLICA IDENTITY FULL;
ALTER TABLE public.estoque_vitrine REPLICA IDENTITY FULL;
ALTER TABLE public.alertas_reposicao REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime'
  ) THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'produtos'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.produtos;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'estoque_vitrine'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.estoque_vitrine;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'alertas_reposicao'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.alertas_reposicao;
  END IF;

  -- O front assina postgres_changes em conferencias_vitrine (hist\u00f3rico em tempo real)
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'conferencias_vitrine'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.conferencias_vitrine;
  END IF;
END
$$;

-- ============================================================================
-- VITRA | SKINA DO PÃO — SQL CONSOLIDADO DA AUDITORIA (LOTES 1 A 4)
-- Idempotente: pode ser executado várias vezes no SQL Editor do Supabase.
-- Mantém as 6 tabelas, RLS e Realtime existentes; só ajusta colunas,
-- constraints e o trigger de proteção de alertas.
--
-- Correções em relação ao rascunho original:
--   * estoque_minimo / estoque_ideal ficam em public.estoque_vitrine (não em
--     public.produtos), por isso o teto de estoque é aplicado nessa tabela;
--   * o CHECK de categoria já aceita as 7 categorias (incl. tapioca_lanches e
--     frios) e NÃO é alterado aqui, para não quebrar dados existentes;
--   * o trigger de alertas reaproveita public.vitra_proteger_auditoria_alertas
--     (mais estrito: bloqueia alteração de campos imutáveis e reabertura),
--     evitando dois triggers BEFORE UPDATE concorrentes na mesma tabela.
-- ============================================================================


-- [BUG-04] capacidade_bandeja opcional (NULL fora de produção própria de pães)
ALTER TABLE public.produtos
  ALTER COLUMN capacidade_bandeja DROP NOT NULL,
  ALTER COLUMN capacidade_bandeja DROP DEFAULT;

-- Saneia dados legados antes de validar as constraints
UPDATE public.produtos
SET
  unidade_controle = CASE
    WHEN categoria = 'panificacao'
      AND origem = 'producao_propria'
      AND unidade_controle IN ('unidade', 'bandeja', 'kg')
      THEN unidade_controle
    ELSE 'unidade'
  END,
  capacidade_bandeja = CASE
    WHEN categoria = 'panificacao'
      AND origem = 'producao_propria'
      AND capacidade_bandeja >= 1
      THEN LEAST(capacidade_bandeja, 120)
    ELSE NULL
  END
WHERE
  (
    NOT (categoria = 'panificacao' AND origem = 'producao_propria')
    AND (capacidade_bandeja IS NOT NULL OR unidade_controle <> 'unidade')
  )
  OR unidade_controle = 'duzia'
  OR (
    capacidade_bandeja IS NOT NULL
    AND (capacidade_bandeja < 1 OR capacidade_bandeja > 120)
  );

ALTER TABLE public.produtos
  DROP CONSTRAINT IF EXISTS chk_vitra_capacidade_bandeja_valida,
  ADD CONSTRAINT chk_vitra_capacidade_bandeja_valida
  CHECK (
    capacidade_bandeja IS NULL
    OR (
      categoria = 'panificacao'
      AND origem = 'producao_propria'
      AND capacidade_bandeja BETWEEN 1 AND 120
    )
  );

ALTER TABLE public.produtos
  DROP CONSTRAINT IF EXISTS chk_vitra_unidade_bandeja_valida,
  ADD CONSTRAINT chk_vitra_unidade_bandeja_valida
  CHECK (
    unidade_controle = 'unidade'
    OR (
      unidade_controle IN ('bandeja', 'kg')
      AND categoria = 'panificacao'
      AND origem = 'producao_propria'
    )
  );

-- [BUG-03] Tetos numéricos unificados em 120 (estoque_minimo/estoque_ideal vivem em estoque_vitrine)
ALTER TABLE public.estoque_vitrine
  DROP CONSTRAINT IF EXISTS chk_vitra_teto_estoque_produtos,
  ADD CONSTRAINT chk_vitra_teto_estoque_produtos
  CHECK (
    estoque_minimo BETWEEN 0 AND 120
    AND estoque_ideal BETWEEN 1 AND 120
  );

ALTER TABLE public.estoque_vitrine
  DROP CONSTRAINT IF EXISTS chk_vitra_teto_saldo_atual,
  ADD CONSTRAINT chk_vitra_teto_saldo_atual
  CHECK (saldo_atual BETWEEN 0 AND 120);

ALTER TABLE public.conferencias_vitrine
  DROP CONSTRAINT IF EXISTS chk_vitra_teto_conferencias,
  ADD CONSTRAINT chk_vitra_teto_conferencias
  CHECK (
    quantidade_digitada BETWEEN 0 AND 120
    AND saldo_anterior BETWEEN 0 AND 120
  ) NOT VALID;

ALTER TABLE public.reposicoes_vitrine
  DROP CONSTRAINT IF EXISTS chk_vitra_teto_qtd_reposta,
  ADD CONSTRAINT chk_vitra_teto_qtd_reposta
  CHECK (quantidade_reposta BETWEEN 1 AND 120) NOT VALID;

-- [BUG-01] Contagens retroativas: passado liberado, futuro limitado a 10 min de tolerância de relógio
ALTER TABLE public.conferencias_vitrine
  DROP CONSTRAINT IF EXISTS chk_vitra_conferencia_sem_futuro_extremo,
  ADD CONSTRAINT chk_vitra_conferencia_sem_futuro_extremo
  CHECK (criado_em <= NOW() + INTERVAL '10 minutes');

-- [CONC-02 / ATEN-01] Proteção de auditoria em alertas_reposicao
CREATE OR REPLACE FUNCTION public.vitra_proteger_auditoria_alertas()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.produto_id IS DISTINCT FROM OLD.produto_id
     OR NEW.aberto_por IS DISTINCT FROM OLD.aberto_por
     OR NEW.criado_em IS DISTINCT FROM OLD.criado_em THEN
    RAISE EXCEPTION 'Não é permitido alterar campos imutáveis de auditoria do alerta.';
  END IF;

  IF OLD.status = 'resolvido' AND NEW.status <> 'resolvido' THEN
    RAISE EXCEPTION 'Um alerta resolvido não pode ser reaberto; registre um novo alerta.';
  END IF;

  IF NEW.status = 'resolvido' AND COALESCE(OLD.status, '') <> 'resolvido' THEN
    NEW.resolvido_por := COALESCE(public.vitra_usuario_id(), OLD.resolvido_por, NEW.resolvido_por);
    NEW.resolvido_em := COALESCE(NEW.resolvido_em, NOW());
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.vitra_proteger_auditoria_alertas() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vitra_proteger_auditoria_alertas() TO authenticated;

-- Remove o trigger duplicado do rascunho, caso já tenha sido criado em alguma execução anterior
DROP TRIGGER IF EXISTS trg_vitra_proteger_alerta_update ON public.alertas_reposicao;
DROP FUNCTION IF EXISTS public.vitra_proteger_alerta_update();

DROP TRIGGER IF EXISTS trg_proteger_auditoria_alertas ON public.alertas_reposicao;
CREATE TRIGGER trg_proteger_auditoria_alertas
  BEFORE UPDATE ON public.alertas_reposicao
  FOR EACH ROW
  EXECUTE FUNCTION public.vitra_proteger_auditoria_alertas();

