# Vitra (Skina do Pão)

**Vitrine Virtual Operacional (PWA Mobile-First)** desenvolvida sob medida para eliminar rupturas na frente de loja e organizar a reposição diária, o catálogo por setores e o balanço físico por turno da padaria e confeitaria **Skina do Pão**.

**Aplicação em Produção:** [https://skina-do-pa0.vercel.app/](https://skina-do-pa0.vercel.app/)

---

## Visão Geral e Recorte do MVP

O **Vitra** substitui controles informais e anotações dispersas por um fluxo digital ágil no celular com sincronização em tempo real, operando de forma independente de frente de caixa/PDV (VR Tech) ou balança e sem módulo financeiro.

### Perfis de Acesso
* **Equipe Balcão (`balcao`):** consulta saldos e status da vitrine e do estoque, realiza contagens físicas por setor ou leitor de código de barras nos turnos **Manhã** e **Tarde**, solicita reposição e confirma chegadas na vitrine, com controle de acessibilidade (`[ + ] Fonte [ - ]` + alto contraste) disponível sempre que necessário.
* **Gestão / Empresária (`gestao`):** visão completa da vitrine, do estoque e do histórico auditável; cadastra, edita e desativa produtos do catálogo; dispara listas consolidadas via **WhatsApp**; e utiliza a barra de acessibilidade iniciando em escala ampliada.

### Regras de Negócio Validadas
* **Conversão em `kg` e Bandeja (`bdj`) exclusivas para Pães:** a parametrização de capacidade de bandeja e exibição de peso equivalente (ex.: `6 bdj · 60 un · 3,00 kg`) aplica-se exclusivamente aos produtos de produção própria do setor **Pães** (garantida na interface e por `CHECK` constraint no PostgreSQL). Demais setores operam estritamente por unidade (`un`).
* **Seleção Manual de Origem:** no cadastro e edição de itens, a Gestão escolhe manualmente entre **Produção Própria**, **Revenda** e **Terceirizado**.
* **Teto Numérico Unificado (`120`):** todos os campos quantitativos (contagem, reposição, saldo inicial, mínimo e meta ideal) aceitam até 3 dígitos com limite máximo de `120`.
* **Turnos Manhã e Tarde com Horário Exato (`HH:mm`):** remoção de *Troca de Turno*; toda contagem registra o turno (**Manhã** ou **Tarde**) e o horário exato de conclusão no Histórico de Balanços.
* **Solicitação Unificada e Fluxo Pós-Balanço:** o botão **Solicitar reposição** (com alto contraste) funciona em `Zerado`, `Crítico` e `Atenção`. Ao encerrar uma contagem, o sistema redireciona automaticamente para **Alertas** destacando os itens urgentes daquele momento.
* **Operação sem Kanban e sem Descarte Manual:** entradas e saídas líquidas são deduzidas automaticamente pela diferença entre os saldos físicos conferidos.

---

## Stack Tecnológica

| Tecnologia | Versão | Papel no Projeto |
| :--- | :--- | :--- |
| **TypeScript** | `7.0+ (Strict)` | Tipagem estática das entidades, regras de domínio, perfis e componentes React |
| **React** | `19.0.1` | Interface reativa para Alertas, Estoque Atual, Balanço e Histórico |
| **Tailwind CSS** | `4.3.3` | Design system mobile-first responsivo (`360px`–`414px`), safe-area iOS e escala proporcional de acessibilidade |
| **Vite + PWA** | `8.3.0 / 2.0.0` | Build rápido e suporte PWA com `vite-plugin-pwa`, Service Worker (`sw.js`) e `manifest.webmanifest` |
| **ZXing + BarcodeDetector** | `0.2.1 / 0.23.0` | Leitura óptica de código de barras via câmera traseira (Android e iOS/Safari) com fallback manual/leitor físico |
| **Supabase** | `2.119.2` | Banco PostgreSQL relacional (6 tabelas), autenticação, Row Level Security (RLS) e sincronização Realtime + Broadcast |
| **Vercel + GitHub** | Produção | Deploy contínuo sob HTTPS habilitando câmera mobile e atualizações instantâneas |

---

## Estrutura Principal do Projeto

```text
SKINA-DO-PA0/
├── public/
│   ├── manifest.webmanifest              # Manifesto PWA (ícones "any" e "maskable" separados)
│   └── pwa-192x192.png                   # Ícones do aplicativo mobile
├── src/
│   ├── components/layout/
│   │   └── AppShell.tsx                  # Cabeçalho, barra inferior mobile e [ + ] Fonte [ - ]
│   ├── context/
│   │   └── BakeryContext.tsx             # Estado global, locks anti-duplo-toque, Realtime e pós-balanço
│   ├── domain/
│   │   ├── vitraEngine.ts                # Regras puras de domínio (status, sugestão, kg em Pães e WhatsApp)
│   │   └── vitraEngine.test.ts           # Suíte com 42 testes unitários automatizados
│   ├── features/
│   │   ├── LoginView.tsx                 # Autenticação vinculada aos perfis da Skina do Pão
│   │   ├── VitrineDashboardView.tsx      # Painel de Alertas, prioridades, reposição unificada e WhatsApp
│   │   ├── EstoqueListaView.tsx          # Consulta por setor e modal de cadastro/edição com seleção de origem
│   │   └── InventarioDiarioView.tsx      # Balanço (Manhã/Tarde), scanner de barras e Histórico com horários
│   ├── lib/
│   │   ├── supabase.ts                   # Cliente Supabase e sessão
│   │   ├── vitraService.ts               # Persistência com tratamento padronizado de erros HTTP/RLS
│   │   └── pwaUpdate.ts                  # Detecção segura de atualização do Service Worker
│   ├── App.tsx                           # Roteamento por perfil e abas principais
│   ├── index.css                         # Tema Vitra, safe-area iOS e escalas responsivas de acessibilidade
│   └── main.tsx                          # Inicialização da aplicação
├── index.html
├── package.json
└── vite.config.ts
```

---

## Requisitos e Instalação Local

### Pré-requisitos
* **Node.js** `20.x` ou superior e **npm** `10.x+`
* Projeto configurado no **Supabase** com as 6 tabelas normalizadas (`usuarios`, `produtos`, `estoque_vitrine`, `conferencias_vitrine`, `alertas_reposicao` e `reposicoes_vitrine`), políticas **RLS**, constraints e **Realtime** habilitados

### Passo a Passo

1. **Clone o repositório e instale as dependências:**
   ```bash
   git clone https://github.com/delfinog-dot/SKINA-DO-PA0.git
   cd SKINA-DO-PA0
   npm install
   ```

2. **Configure as variáveis de ambiente:**
   Crie um arquivo `.env` na raiz do projeto (a partir do `.env.example`) e preencha com as credenciais públicas do seu projeto Supabase:
   ```env
   VITE_SUPABASE_URL=https://seu-projeto.supabase.co
   VITE_SUPABASE_ANON_KEY=sua-chave-publica-anon
   ```
   > **Segurança:** nunca versione o arquivo `.env` nem exponha chaves privadas (`service_role`) no código frontend.

3. **Execute o servidor de desenvolvimento:**
   ```bash
   npm run dev
   ```
   Acesse `http://localhost:5173` no navegador.

---

## Scripts e Qualidade

| Comando | Descrição |
| :--- | :--- |
| `npm run dev` | Inicia o servidor de desenvolvimento local |
| `npm run lint` | Executa a verificação de tipos TypeScript (`tsc --noEmit`) |
| `npm test` | Roda os **42 testes unitários** das regras de domínio (`src/domain/vitraEngine.test.ts`) |
| `npm run build` | Gera o pacote otimizado de produção e o Service Worker PWA |
| `npm run preview` | Visualiza localmente o build gerado em `dist/` |

---

## 📱 Instalação como Aplicativo no Celular (PWA)

1. Abra **[https://skina-do-pa0.vercel.app/](https://skina-do-pa0.vercel.app/)** no **Chrome** (Android) ou **Safari** (iPhone/iOS).
2. Toque no menu do navegador (**Compartilhar** no iOS ou **⋮** no Android) e selecione **Adicionar à Tela de Início** / **Instalar aplicativo**.
3. O Vitra será instalado em tela cheia, com suporte à câmera traseira para leitura de código de barras.

---

## Autoria

Desenvolvido por **Gabrielly Delfino de Souza Pereira** para a **Skina do Pão**.