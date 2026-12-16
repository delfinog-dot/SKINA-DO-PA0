-- IMPORTANTE: executar somente DEPOIS da migracao_rpc_operacoes_atomicas.sql,
-- do teste das RPCs e do deploy completo do front. Este arquivo nao deve ser aplicado antes disso.

-- Endurecimento planejado: revogar o UPDATE direto de saldo_atual do perfil balcao.
-- A policy estoque_vitrine_update_equipe deve passar a valer somente para gestao.
