-- ============================================================================
-- VITRA | SKINA DO PÃO
-- seed_vitrine.sql — Carga Inicial Idempotente da Vitrine (6 Produtos Base)
-- ============================================================================

-- 1. Catálogo base de 6 produtos reais de exemplo da vitrine
INSERT INTO public.produtos (
  codigo_referencia,
  nome,
  categoria,
  origem,
  unidade_controle,
  capacidade_bandeja,
  ativo
)
VALUES
  ('101', 'Pão Francês', 'panificacao', 'producao_propria', 'unidade', 25, TRUE),
  ('201', 'Coxinha de Frango', 'salgados_terceirizados', 'terceirizado', 'unidade', NULL, TRUE),
  ('202', 'Enroladinho Assado', 'salgados_terceirizados', 'terceirizado', 'unidade', NULL, TRUE),
  ('301', 'Bolo de Cenoura', 'bolos_confeitaria', 'producao_propria', 'unidade', NULL, TRUE),
  ('401', 'Coca-Cola Lata', 'bebidas', 'revenda', 'unidade', NULL, TRUE),
  ('402', 'Água Mineral 500ml', 'bebidas', 'revenda', 'unidade', NULL, TRUE)
ON CONFLICT (codigo_referencia) DO UPDATE
SET
  nome = EXCLUDED.nome,
  categoria = EXCLUDED.categoria,
  origem = EXCLUDED.origem,
  unidade_controle = EXCLUDED.unidade_controle,
  capacidade_bandeja = EXCLUDED.capacidade_bandeja,
  ativo = EXCLUDED.ativo;

-- 2. Inicialização 1:1 de estoque_vitrine para cada um dos 6 produtos
INSERT INTO public.estoque_vitrine (
  produto_id,
  saldo_atual,
  estoque_minimo,
  estoque_ideal
)
SELECT
  p.id,
  v.saldo_atual,
  v.estoque_minimo,
  v.estoque_ideal
FROM (
  VALUES
    ('101', 18, 35, 120),
    ('201', 4, 8, 25),
    ('202', 10, 8, 22),
    ('301', 6, 3, 10),
    ('401', 18, 10, 36),
    ('402', 24, 12, 36)
) AS v(codigo_referencia, saldo_atual, estoque_minimo, estoque_ideal)
JOIN public.produtos p
  ON p.codigo_referencia = v.codigo_referencia
ON CONFLICT (produto_id) DO NOTHING;
