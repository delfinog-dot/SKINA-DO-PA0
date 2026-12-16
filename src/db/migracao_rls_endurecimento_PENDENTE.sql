-- IMPORTANTE: executar somente DEPOIS da migracao_rpc_operacoes_atomicas.sql,
-- dos testes das RPCs e do deploy do front que usa as RPCs.

CREATE OR REPLACE FUNCTION public.vitra_bloquear_update_direto_saldo()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF NEW.saldo_atual IS DISTINCT FROM OLD.saldo_atual
    AND NOT public.vitra_eh_gestao()
    AND COALESCE(current_setting('vitra.rpc_saldo_update', true), 'off') <> 'on'
  THEN
    RAISE EXCEPTION 'Alterações de saldo devem usar as operações da Vitra'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_vitra_bloquear_update_direto_saldo
  ON public.estoque_vitrine;

CREATE TRIGGER trg_vitra_bloquear_update_direto_saldo
  BEFORE UPDATE OF saldo_atual ON public.estoque_vitrine
  FOR EACH ROW
  EXECUTE FUNCTION public.vitra_bloquear_update_direto_saldo();
