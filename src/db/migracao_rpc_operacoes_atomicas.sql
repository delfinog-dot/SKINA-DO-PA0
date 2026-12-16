-- Migration idempotente para operações atômicas da Vitrine

CREATE OR REPLACE FUNCTION public.vitra_registrar_reposicao(
  p_produto_id uuid,
  p_quantidade int
)
RETURNS int
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_saldo int;
  v_minimo int;
  v_novo_saldo int;
  v_alerta_id uuid;
BEGIN
  IF p_quantidade IS NULL OR p_quantidade < 1 OR p_quantidade > 120 THEN
    RAISE EXCEPTION 'Quantidade de reposição inválida';
  END IF;

  SELECT e.saldo_atual, e.estoque_minimo
    INTO v_saldo, v_minimo
  FROM public.estoque_vitrine e
  WHERE e.produto_id = p_produto_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Registro de saldo da vitrine não encontrado';
  END IF;

  v_novo_saldo := v_saldo + p_quantidade;
  IF v_novo_saldo > 120 THEN
    RAISE EXCEPTION 'O saldo na vitrine não pode ultrapassar 120';
  END IF;

  PERFORM set_config('vitra.rpc_saldo_update', 'on', true);
  UPDATE public.estoque_vitrine
  SET saldo_atual = v_novo_saldo, atualizado_em = now()
  WHERE produto_id = p_produto_id;
  PERFORM set_config('vitra.rpc_saldo_update', 'off', true);

  SELECT a.id INTO v_alerta_id
  FROM public.alertas_reposicao a
  WHERE a.produto_id = p_produto_id AND a.status = 'aberto'
  ORDER BY a.criado_em DESC
  LIMIT 1;

  INSERT INTO public.reposicoes_vitrine (
    produto_id, alerta_id, usuario_id, quantidade_reposta
  )
  VALUES (
    p_produto_id,
    v_alerta_id,
    public.vitra_usuario_id(),
    p_quantidade
  );

  IF v_novo_saldo > v_minimo THEN
    UPDATE public.alertas_reposicao
    SET status = 'resolvido',
        resolvido_por = public.vitra_usuario_id(),
        resolvido_em = now()
    WHERE produto_id = p_produto_id AND status = 'aberto';
  ELSE
    UPDATE public.alertas_reposicao
    SET nivel = CASE WHEN v_novo_saldo = 0 THEN 'critico' ELSE 'atencao' END
    WHERE produto_id = p_produto_id AND status = 'aberto';
  END IF;

  RETURN v_novo_saldo;
END;
$$;

CREATE OR REPLACE FUNCTION public.vitra_registrar_contagem_lote(
  p_itens jsonb,
  p_criado_em timestamptz,
  p_atualizar_saldo boolean
)
RETURNS SETOF public.conferencias_vitrine
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_item jsonb;
  v_produto_id uuid;
  v_quantidade int;
  v_saldo_anterior int;
  v_estoque_minimo int;
  v_usuario_id uuid;
  v_conferencia public.conferencias_vitrine;
BEGIN
  IF p_itens IS NULL OR jsonb_typeof(p_itens) <> 'array' THEN
    RAISE EXCEPTION 'Itens de contagem inválidos';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_itens)
  LOOP
    v_quantidade := (v_item->>'quantidade')::int;
    IF v_quantidade IS NULL OR v_quantidade < 0 OR v_quantidade > 120 THEN
      RAISE EXCEPTION 'Quantidade de contagem inválida';
    END IF;
  END LOOP;

  v_usuario_id := public.vitra_usuario_id();
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_itens)
  LOOP
    v_produto_id := (v_item->>'produto_id')::uuid;
    v_quantidade := (v_item->>'quantidade')::int;

    IF p_atualizar_saldo THEN
      SELECT e.saldo_atual, e.estoque_minimo
        INTO v_saldo_anterior, v_estoque_minimo
      FROM public.estoque_vitrine e
      WHERE e.produto_id = v_produto_id
      FOR UPDATE;

      PERFORM set_config('vitra.rpc_saldo_update', 'on', true);
      UPDATE public.estoque_vitrine
      SET saldo_atual = v_quantidade, atualizado_em = now()
      WHERE produto_id = v_produto_id;
      PERFORM set_config('vitra.rpc_saldo_update', 'off', true);
    ELSE
      SELECT c.quantidade_digitada
        INTO v_saldo_anterior
      FROM public.conferencias_vitrine c
      WHERE c.produto_id = v_produto_id
        AND c.criado_em < p_criado_em
      ORDER BY c.criado_em DESC
      LIMIT 1;

      IF NOT FOUND THEN
        v_saldo_anterior := v_quantidade;
      END IF;

      SELECT e.estoque_minimo
        INTO v_estoque_minimo
      FROM public.estoque_vitrine e
      WHERE e.produto_id = v_produto_id;
    END IF;

    INSERT INTO public.conferencias_vitrine (
      produto_id, usuario_id, quantidade_digitada, saldo_anterior, diferenca, criado_em
    )
    VALUES (
      v_produto_id,
      v_usuario_id,
      v_quantidade,
      v_saldo_anterior,
      v_quantidade - v_saldo_anterior,
      p_criado_em
    )
    RETURNING * INTO v_conferencia;

    RETURN NEXT v_conferencia;

    IF p_atualizar_saldo THEN
      IF v_quantidade = 0 THEN
        INSERT INTO public.alertas_reposicao (
          produto_id, nivel, status, aberto_por, criado_em
        )
        VALUES (
          v_produto_id, 'critico', 'aberto', v_usuario_id, now()
        )
        ON CONFLICT DO NOTHING;
        UPDATE public.alertas_reposicao
        SET nivel = 'critico'
        WHERE produto_id = v_produto_id AND status = 'aberto';
      ELSIF v_quantidade <= v_estoque_minimo THEN
        INSERT INTO public.alertas_reposicao (
          produto_id, nivel, status, aberto_por, criado_em
        )
        VALUES (
          v_produto_id, 'atencao', 'aberto', v_usuario_id, now()
        )
        ON CONFLICT DO NOTHING;
        UPDATE public.alertas_reposicao
        SET nivel = 'atencao'
        WHERE produto_id = v_produto_id AND status = 'aberto';
      ELSE
        UPDATE public.alertas_reposicao
        SET status = 'resolvido',
            resolvido_por = v_usuario_id,
            resolvido_em = now()
        WHERE produto_id = v_produto_id AND status = 'aberto';
      END IF;
    END IF;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.vitra_registrar_reposicao(uuid, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vitra_registrar_reposicao(uuid, int) TO authenticated;

REVOKE ALL ON FUNCTION public.vitra_registrar_contagem_lote(jsonb, timestamptz, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vitra_registrar_contagem_lote(jsonb, timestamptz, boolean) TO authenticated;
