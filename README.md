# Vitra | Skina do Pão

Aplicação web responsiva (mobile-first para celular e tablet) focada exclusivamente na **Vitrine Virtual de Reposição** da padaria **Skina do Pão**: espelho visual de saldos por setor físico (teto operacional unificado de `120` itens / máx. 3 dígitos), contagem manual ou via código de barras (`BarcodeDetector` / leitor com `Enter`) com ajuste automático de entradas e saídas, painel unificado **Pedir para repor** com geração rápida de **lista para WhatsApp** (**Copiar p/ WhatsApp**, somente quantidades, zero módulo financeiro e sem controle de descarte) e sincronização instantânea via **Supabase Auth + PostgreSQL (RLS nas 6 tabelas) + Supabase Realtime (Postgres Changes + Broadcast)**.

---

## Principais Recursos da Vitrine Virtual

- **Painel de Reposição Unificado ("Pedir para repor")**:
  - Consolida todos os alertas pendentes da vitrine em uma única seção e contador (**Pedir para repor**), com confirmação rápida de reposição/chegada e botão **Copiar p/ WhatsApp** preservado para os itens pendentes.
  - **Botão de reposição inteligente por nível de estoque na Vitrine**: oculto quando o item está **OK** (`saldoAtual >= estoqueIdeal`, salvo alerta pendente), discreto em **Atenção** (`estoqueMinimo < saldoAtual < estoqueIdeal`) e chamativo (respeitando `prefers-reduced-motion`) em **Crítico** ou **Zerado**.
- **Estoque (Somente Consulta) & Balanço por Setores / Código de Barras**:
  - Visualização limpa de estoque agrupada por setores (**Pães**, **Salgados**, **Lanches**, **Bolos / Doces**, **Frios**, **Bebidas / Freezer** e **Outros**), com sugestão de estoque mínimo no cadastro, indicadores de validade/tempo, balanço de terceirizados e picos de fabricação quando aplicável.
  - Histórico de Balanços otimizado para celular com lista alinhada em colunas (`tabular-nums`: **Saldo final** e **Movimentação** `+` entrada / `-` saída) e barra compacta de filtros de período acessível.
- **Copiar p/ WhatsApp (Zero Dados Financeiros)**: copia com 1 toque o resumo formatado apenas com quantidades e unidades (`pedir X un | atual | meta`) — toda a parte financeira permanece exclusivamente no **VR Tech** (sem integração direta).

---

## 1. Pré-requisitos

- **Node.js 22+** e **npm**
- Um projeto ativo no **[Supabase](https://supabase.com)**

---

## 2. Instalação e Configuração Passo a Passo

### Passo 1 — Instalar dependências

```bash
npm install
```

### Passo 2 — Configurar variáveis de ambiente (`.env.local`)

Copie o arquivo `.env.example` para `.env.local` na raiz do projeto e preencha com a URL e a chave pública (`anon` / `publishable`) do seu projeto Supabase:

```env
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=SUA_CHAVE_PUBLICA_SUPABASE
PORT=3000
```

> Nunca coloque a `service_role` key no `.env.local` ou no frontend. O arquivo `.env.local` já está listado no `.gitignore`.

### Passo 3 — Criar as tabelas, políticas RLS, Realtime e carga inicial no Supabase

No painel do Supabase, abra **SQL Editor → New query** e execute, nesta ordem:

1. Todo o conteúdo de [`src/db/schema_vitrine.sql`](./src/db/schema_vitrine.sql) (cria exclusivamente as 6 tabelas normalizadas da vitrine, funções auxiliares sem recursão, políticas de Row Level Security, índice único parcial `idx_alerta_ativo_unico` e publicação Realtime em `estoque_vitrine` e `alertas_reposicao`).
2. Todo o conteúdo de [`src/db/seed_vitrine.sql`](./src/db/seed_vitrine.sql) (insere de forma idempotente os 6 produtos reais de exemplo da vitrine — Pão Francês, Coxinha de Frango, Enroladinho Assado, Bolo de Cenoura, Coca-Cola Lata e Água Mineral 500ml — e inicializa seus saldos em `estoque_vitrine`).

### Passo 4 — Criar usuários no Supabase Auth e vincular em `public.usuarios`

1. No painel do Supabase, acesse **Authentication → Users → Add user → Create new user** (marque **Auto Confirm User**) e crie contas de teste com **E-mail e Senha**, por exemplo:
   - `gestao@skinadopao.local` (papel `gestao` — acesso total + botão **+ Novo Produto**)
   - `balcao@skinadopao.local` (papel `balcao` — contagem digitada, alertas e reposição)
   - `producao@skinadopao.local` (papel `producao` — acompanhamento de alertas e reposição)
2. Em seguida, no **SQL Editor**, vincule os usuários criados na tabela `public.usuarios`:

```sql
INSERT INTO public.usuarios (auth_user_id, nome, papel, ativo)
SELECT id, 'Gestão Skina do Pão', 'gestao', TRUE
FROM auth.users
WHERE email = 'gestao@skinadopao.local'
ON CONFLICT (auth_user_id) DO UPDATE
SET nome = EXCLUDED.nome, papel = EXCLUDED.papel, ativo = TRUE;

INSERT INTO public.usuarios (auth_user_id, nome, papel, ativo)
SELECT id, 'Atendimento Balcão', 'balcao', TRUE
FROM auth.users
WHERE email = 'balcao@skinadopao.local'
ON CONFLICT (auth_user_id) DO UPDATE
SET nome = EXCLUDED.nome, papel = EXCLUDED.papel, ativo = TRUE;

INSERT INTO public.usuarios (auth_user_id, nome, papel, ativo)
SELECT id, 'Equipe Produção', 'producao', TRUE
FROM auth.users
WHERE email = 'producao@skinadopao.local'
ON CONFLICT (auth_user_id) DO UPDATE
SET nome = EXCLUDED.nome, papel = EXCLUDED.papel, ativo = TRUE;
```

### Passo 5 — Executar a aplicação

```bash
npm run dev
```

Acesse `http://localhost:3000` no navegador (ou em janelas lado a lado simulando celular e tablet no DevTools).

---

## 3. Comandos de Verificação e Testes

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Inicia o servidor Express + Vite em `http://localhost:3000` |
| `npm run lint` | Verifica toda a tipagem TypeScript (`tsc --noEmit`) |
| `npm test` | Executa a suíte de testes unitários de domínio (`src/domain/vitraEngine.test.ts`) |
| `npm run build` | Gera o bundle otimizado de produção em `dist/` |

### Roteiro rápido para validar a demonstração

1. **Login real e controle de acesso**: entre com `gestao@skinadopao.local` (vê o botão **+ Novo Produto**) e em outra aba anônima/aparelho com `balcao@skinadopao.local` (opera vitrine e contagem sem cadastro de catálogo).
2. **Contagem digitada e alerta único**: digite um valor abaixo do mínimo ou `0` em um produto e clique em **Salvar** — o alerta abre sem duplicar mesmo após novas contagens baixas.
3. **Tempo real entre dois aparelhos e duas filas de reposição**: observe a segunda aba/aparelho atualizar automaticamente o saldo, separar itens entre **Retirar para Vitrine** e **Pedir para Repor**, ou mover uma bebida para compra externa ao clicar em **Sem reserva (pedir compra)**.
4. **Lista de WhatsApp sem valores financeiros**: clique em **Copiar lista para WhatsApp** na fila **Pedir para Repor** e cole o texto contendo exclusivamente quantidades e metas da vitrine.
5. **Reposição encerrando alerta**: informe a quantidade reposta e clique em **Confirmar Reposição** (ou **Repor na Vitrine** / **Confirmar Chegada / Repor**) — ao ultrapassar o mínimo, o alerta passa para `resolvido` nas duas telas.
6. **Saldo estático**: mantenha a tela aberta sem interagir — nenhum item sofre baixa automática em segundo plano.
7. **Modo offline honesto**: ative *Offline* na aba *Network* do navegador e tente salvar uma contagem — o sistema exibe o banner `"Sem conexão com a internet — as alterações não foram sincronizadas"` e não simula gravação concluída.

---

## 4. Limitações Conhecidas desta Versão

- **Notificações com o navegador/aplicativo fechado**: nesta versão, os alertas funcionam em tempo real na tela (via Supabase Realtime), com aviso sonoro discreto e disparo pela `Notification API` do navegador enquanto o aplicativo estiver aberto em uma aba/tela. O envio de notificações push nativas com o navegador totalmente fechado em segundo plano exige infraestrutura adicional de **Web Push (chaves VAPID) + Service Worker + Supabase Edge Function/Webhook**, prevista para evolução futura.
- **Sem integração direta com o caixa VR Tech**: o sistema não realiza polling nem importa vendas automaticamente do PDV/balança VR Tech nesta etapa. Toda alteração de saldo na vitrine ocorre exclusivamente por ação explícita da equipe (contagem digitada ou reposição confirmada).
- **Escopo estrito de vitrine**: módulos de leitura de notas fiscais, compras, estoque de depósito/câmara fria e relatórios financeiros não fazem parte desta versão (as rotas `/api/notas` e `/api/notas/*` permanecem bloqueadas com HTTP `403`).
