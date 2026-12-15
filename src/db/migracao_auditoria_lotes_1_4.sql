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

BEGIN;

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
  DROP CONSTRAINT IF EXISTS chk_estoque_vitrine_teto_9999;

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
  DROP CONSTRAINT IF EXISTS chk_conferencias_vitrine_teto_9999,
  DROP CONSTRAINT IF EXISTS chk_vitra_teto_conferencias,
  ADD CONSTRAINT chk_vitra_teto_conferencias
  CHECK (
    quantidade_digitada BETWEEN 0 AND 120
    AND saldo_anterior BETWEEN 0 AND 120
  ) NOT VALID;

ALTER TABLE public.reposicoes_vitrine
  DROP CONSTRAINT IF EXISTS chk_reposicoes_vitrine_teto_9999,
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

COMMIT;
