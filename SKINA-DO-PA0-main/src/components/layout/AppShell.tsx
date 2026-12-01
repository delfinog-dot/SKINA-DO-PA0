import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Copy,
  Database,
  Loader2,
  Lock,
  LogOut,
  PackagePlus,
  ShoppingBag,
  Store,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import {
  MENSAGEM_SEM_CONEXAO,
  useBakery,
} from '../../context/BakeryContext.tsx';
import type { AbaSistema } from '../../context/BakeryContext.tsx';
import {
  NOME_CLIENTE_LOJA,
  NOME_SISTEMA,
  SUBTITULO_AMBIENTE,
} from '../../data/seedData.ts';

const ABAS_CONFIG: Record<
  AbaSistema,
  {
    rotulo: string;
    rotuloMobile: string;
    Icone: typeof Store;
  }
> = {
  vitrine: {
    rotulo: 'Vitrine & Alertas',
    rotuloMobile: 'Vitrine',
    Icone: Store,
  },
  contagem: {
    rotulo: 'Contagem Digitada',
    rotuloMobile: 'Contagem',
    Icone: ClipboardCheck,
  },
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    perfilAtivo,
    semConexaoSincronizacao,
    produtosEmOperacao,
    abaAtiva,
    abasPermitidas,
    selecionarAba,
    logout,
    alertasReposicao,
    filaRetirarVitrine,
    filaPedirCompra,
    alertaTempoRealDestaqueId,
    reporProduto,
    copiarListaReposicaoWhatsApp,
    toast,
    limparToast,
    estado,
    permissaoNotificacao,
    modalNotificacaoBloqueadaAberto,
    ativarAlertasCelular,
    fecharModalNotificacaoBloqueada,
    alternarSomAlertas,
  } = useBakery();

  const [saindo, setSaindo] = useState<boolean>(false);
  const [painelAlertasExpandidoMobile, setPainelAlertasExpandidoMobile] =
    useState<boolean>(false);

  if (!perfilAtivo) return null;

  const totalAlertas = alertasReposicao.length;

  const handleLogout = async () => {
    if (saindo) return;
    setSaindo(true);
    try {
      await logout();
    } finally {
      setSaindo(false);
    }
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#F2E9DF] text-[#2C1E18]">
      {/* Cabeçalho Cacau/Espresso (#4A3228) com tipografia creme (#FAF4EC) e Safe Area do iPhone */}
      <header className="sticky top-0 z-30 w-full max-w-full border-b border-[#3D281E] bg-[#4A3228] pb-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] text-[#FAF4EC] shadow-vitra">
        <div className="mx-auto flex min-h-[44px] w-full max-w-6xl items-center justify-between gap-2 px-4 sm:gap-3 sm:px-6">
          {/* Zona 1: Marca Vitra | Skina do Pão */}
          <div className="flex min-w-0 flex-1 items-baseline gap-2 md:flex-initial">
            <span
              data-testid="brand-wordmark"
              className="truncate font-display text-xl font-bold tracking-tight text-[#FAF4EC]"
            >
              {NOME_SISTEMA}
            </span>
            <span className="hidden truncate text-xs font-medium text-[#D9C8B8] sm:inline">
              | {NOME_CLIENTE_LOJA}
            </span>
          </div>

          {/* Zona 2: Navegação principal tablet & desktop (md:flex) */}
          <nav
            aria-label="Navegação principal"
            data-testid="desktop-top-nav"
            className="hidden min-w-0 items-center gap-4 md:flex lg:gap-6"
          >
            {abasPermitidas.map((aba) => {
              const cfg = ABAS_CONFIG[aba];
              const Icone = cfg.Icone;
              const ativa = abaAtiva === aba;
              return (
                <button
                  key={aba}
                  type="button"
                  onClick={() => selecionarAba(aba)}
                  data-testid={`desktop-nav-${aba}`}
                  className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap px-2 text-xs font-medium transition-colors lg:gap-2 lg:text-sm ${
                    ativa
                      ? 'font-semibold text-[#FAF4EC] underline decoration-[#C86D51] decoration-2 underline-offset-8'
                      : 'text-[#D9C8B8] hover:text-[#FAF4EC]'
                  }`}
                >
                  <Icone className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap lg:hidden">
                    {cfg.rotuloMobile}
                  </span>
                  <span className="hidden whitespace-nowrap lg:inline">
                    {cfg.rotulo}
                  </span>
                  {aba === 'vitrine' && totalAlertas > 0 && (
                    <span className="font-mono text-xs font-bold text-[#FDBA9F] tabular-nums">
                      ({totalAlertas})
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zona 3: Operador autenticado & Sair */}
          <div className="flex shrink-0 items-center gap-2.5">
            <span
              data-testid="header-user-context"
              className="hidden whitespace-nowrap text-xs text-[#D9C8B8] lg:inline"
            >
              {perfilAtivo.nome} · {perfilAtivo.funcao}
            </span>

            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={saindo}
              data-testid="logout-btn"
              className="flex min-h-[44px] min-w-[44px] shrink-0 touch-manipulation items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#FAF4EC]/20 bg-[#3D281E] px-3.5 py-2 text-xs font-semibold text-[#FAF4EC] transition-colors hover:bg-[#2F1E16] active:bg-[#241610] disabled:opacity-50"
            >
              {saindo ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
              ) : (
                <LogOut className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="whitespace-nowrap">Sair</span>
            </button>
          </div>
        </div>
      </header>

      {/* Banner obrigatório de modo offline / falha de rede */}
      {semConexaoSincronizacao && (
        <div
          role="alert"
          data-testid="offline-banner"
          className="w-full max-w-full border-b border-[#B53A22]/40 bg-[#9A2F1B] px-4 py-2.5 text-[#FAF4EC]"
        >
          <div className="mx-auto flex w-full max-w-6xl min-w-0 items-center justify-center gap-2 text-center text-xs font-semibold sm:text-sm">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span className="min-w-0 break-words">{MENSAGEM_SEM_CONEXAO}</span>
          </div>
        </div>
      )}

      {/* Conteúdo Principal */}
      <main className="mx-auto w-full max-w-6xl overflow-x-hidden space-y-4 px-4 pb-[calc(env(safe-area-inset-bottom)+6rem)] pt-4 sm:px-6 sm:pt-5 md:pb-8">
        {/* Faixa de contexto da loja + indicador real de conexão + controles de alerta */}
        <div className="flex w-full max-w-full min-w-0 flex-col gap-3 rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] px-4 py-3 shadow-vitra sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <p className="min-w-0 break-words text-xs font-medium text-[#6E584C]">
                <span className="font-semibold text-[#2C1E18]">
                  {NOME_CLIENTE_LOJA}
                </span>{' '}
                · {perfilAtivo.nome} ({perfilAtivo.funcao})
              </p>
              <span
                data-testid="connection-mode-badge"
                className={`inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${
                  semConexaoSincronizacao
                    ? 'border-[#B53A22]/35 bg-[#FCE8E4] text-[#9A2F1B]'
                    : 'border-[#4E7A58]/35 bg-[#E7F2EA] text-[#2A4C32]'
                }`}
              >
                {semConexaoSincronizacao ? (
                  <>
                    <WifiOff className="h-3 w-3 shrink-0" />
                    <span>Sem conexão</span>
                  </>
                ) : (
                  <>
                    <Database className="h-3 w-3 shrink-0" />
                    <span>Supabase Online</span>
                  </>
                )}
              </span>
            </div>
            <p className="min-w-0 break-words text-[11px] text-[#8C7466]">
              {SUBTITULO_AMBIENTE}
            </p>
          </div>

          <div className="flex w-full max-w-full min-w-0 flex-wrap items-stretch gap-2 sm:w-auto">
            <button
              type="button"
              onClick={() => void ativarAlertasCelular()}
              data-testid="enable-mobile-alerts-btn"
              className={`flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-center text-xs font-semibold leading-tight transition-colors sm:flex-initial sm:whitespace-nowrap ${
                permissaoNotificacao === 'granted'
                  ? 'border border-[#4E7A58]/30 bg-[#E7F2EA] text-[#325439]'
                  : permissaoNotificacao === 'denied'
                  ? 'border border-[#B53A22]/30 bg-[#FCE8E4] text-[#9A2F1B]'
                  : 'bg-[#C86D51] text-[#FAF4EC] hover:bg-[#B35A3E]'
              }`}
            >
              {permissaoNotificacao === 'granted' ? (
                <BellRing className="h-3.5 w-3.5 shrink-0" />
              ) : permissaoNotificacao === 'denied' ? (
                <BellOff className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Bell className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="min-w-0 break-words">
                {permissaoNotificacao === 'granted'
                  ? 'Alertas ativos'
                  : permissaoNotificacao === 'denied'
                  ? 'Alertas bloqueados'
                  : 'Ativar alertas'}
              </span>
            </button>

            <button
              type="button"
              onClick={alternarSomAlertas}
              data-testid="toggle-alert-sound-btn"
              aria-label={
                estado.somAlertasAtivo
                  ? 'Desativar som de alertas'
                  : 'Ativar som de alertas'
              }
              className="flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3 py-2 text-center text-xs font-semibold leading-tight text-[#4A3228] transition-colors hover:bg-[#EDE0D1] sm:flex-initial sm:whitespace-nowrap"
            >
              {estado.somAlertasAtivo ? (
                <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#C86D51]" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 shrink-0 text-[#6E584C]" />
              )}
              <span className="min-w-0 break-words">
                {estado.somAlertasAtivo ? 'Som ligado' : 'Som mudo'}
              </span>
            </button>
          </div>
        </div>

        {/* Central de Alertas no Topo dividida em 2 filas operacionais (sem dados financeiros) */}
        {totalAlertas > 0 &&
          (abaAtiva === 'vitrine' ? (
            <section
              aria-label="Filas operacionais de reposição da vitrine"
              data-testid="urgent-alerts-banner"
              className="animate-urgent-pulse w-full max-w-full min-w-0 overflow-hidden rounded-2xl border border-[#B53A22]/45 bg-[#FCE8E4]/90 p-3.5 shadow-vitra sm:p-4"
            >
              {/* Cabeçalho compacto clicável no mobile (recolhível para não esconder os cards da vitrine) */}
              <button
                type="button"
                onClick={() =>
                  setPainelAlertasExpandidoMobile((prev) => !prev)
                }
                aria-expanded={painelAlertasExpandidoMobile}
                aria-controls="queues-reposicao-panel"
                data-testid="toggle-mobile-alerts-panel-btn"
                className="flex min-h-[44px] w-full min-w-0 items-center justify-between gap-2 rounded-xl text-left transition-colors md:hidden"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <div className="animate-urgent-badge-pulse flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#B53A22] text-[#FAF4EC]">
                    <AlertTriangle className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-sm font-bold leading-tight break-words text-[#7F2312]">
                      Painel de Reposição
                    </p>
                    <p
                      data-testid="mobile-alerts-summary"
                      className="mt-0.5 truncate text-xs font-semibold tabular-nums text-[#9A2F1B]"
                    >
                      {totalAlertas}{' '}
                      {totalAlertas === 1
                        ? 'item em alerta'
                        : 'itens em alerta'}{' '}
                      · Retirar ({filaRetirarVitrine.length}) · Pedir (
                      {filaPedirCompra.length})
                    </p>
                  </div>
                </div>

                <span className="inline-flex min-h-[36px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-[#B53A22]/35 bg-[#FBF6EF] px-2.5 py-1.5 text-xs font-bold text-[#7F2312]">
                  <span>
                    {painelAlertasExpandidoMobile ? 'Recolher' : 'Expandir'}
                  </span>
                  {painelAlertasExpandidoMobile ? (
                    <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                  )}
                </span>
              </button>

              {/* Cabeçalho completo em desktop (sempre expandido a partir de md:) */}
              <div className="hidden min-w-0 items-start gap-2.5 md:flex">
                <div className="animate-urgent-badge-pulse mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#B53A22] text-[#FAF4EC]">
                  <AlertTriangle className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-base font-bold leading-snug break-words text-[#7F2312]">
                    Painel de Reposição da Vitrine ({totalAlertas}{' '}
                    {totalAlertas === 1 ? 'item em alerta' : 'itens em alerta'})
                  </h2>
                  <p className="mt-0.5 break-words text-xs leading-relaxed text-[#9A2F1B]">
                    Separado automaticamente entre retirada imediata (forno /
                    geladeira) e lista de encomenda/compra externa.
                  </p>
                </div>
              </div>

              <div
                id="queues-reposicao-panel"
                className={`${
                  painelAlertasExpandidoMobile ? 'mt-3.5 grid' : 'hidden'
                } w-full max-w-full min-w-0 grid-cols-1 gap-3.5 sm:gap-4 md:mt-3.5 md:grid md:grid-cols-2`}
              >
                {/* Fila 1: Retirar para Vitrine */}
                <div
                  data-testid="queue-retirar-vitrine"
                  className="flex w-full max-w-full min-w-0 flex-col justify-between rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] p-3.5 shadow-vitra"
                >
                  <div className="min-w-0">
                    <div className="flex min-w-0 items-start justify-between gap-2 border-b border-[#DFD2C2]/80 pb-2.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EDE0D1] text-[#3D281E]">
                          <PackagePlus className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-display text-sm font-bold break-words text-[#2C1E18]">
                            Retirar para Vitrine ({filaRetirarVitrine.length})
                          </h3>
                          <p className="break-words text-[11px] text-[#6E584C]">
                            Levar da produção/forno ou estoque interno
                          </p>
                        </div>
                      </div>
                    </div>

                    {filaRetirarVitrine.length === 0 ? (
                      <p className="py-4 text-center text-xs text-[#6E584C]">
                        Nenhum item aguardando retirada interna no momento.
                      </p>
                    ) : (
                      <div className="mt-3 space-y-2.5">
                        {filaRetirarVitrine.map((item) => {
                          const emOperacao = Boolean(
                            produtosEmOperacao[item.id]
                          );
                          const recemRecebido =
                            alertaTempoRealDestaqueId === item.id;
                          const qtdSugerida = Math.max(
                            1,
                            item.estoqueIdeal - item.quantidadeAtual
                          );
                          const rotuloNivel =
                            item.quantidadeAtual === 0
                              ? 'Zerado'
                              : item.quantidadeAtual <= item.estoqueMinimo
                              ? 'Crítico'
                              : 'Solicitado';

                          return (
                            <div
                              key={item.id}
                              data-testid={`alert-item-${item.id}`}
                              className={`flex min-w-0 flex-col gap-2.5 rounded-xl border bg-[#F2E9DF]/65 p-3 transition-all sm:flex-row sm:items-center sm:justify-between ${
                                recemRecebido
                                  ? 'border-[#B53A22] ring-2 ring-[#B53A22]/35'
                                  : 'border-[#DFD2C2]'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                  <p className="min-w-0 break-words text-sm font-bold leading-snug text-[#2C1E18]">
                                    {item.nome}
                                  </p>
                                  <span className="rounded-md bg-[#FCE8E4] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#B53A22]">
                                    {rotuloNivel}
                                  </span>
                                  {recemRecebido && (
                                    <span className="rounded-md bg-[#B53A22] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#FAF4EC]">
                                      Tempo real
                                    </span>
                                  )}
                                </div>
                                <p className="mt-1 flex flex-wrap items-center gap-x-1.5 font-mono text-xs font-semibold tabular-nums text-[#4A3228]">
                                  <span>
                                    Atual: {item.quantidadeAtual} {item.unidade}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    Mín: {item.estoqueMinimo} {item.unidade}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-[#B53A22]">
                                    Sugerido: +{qtdSugerida} {item.unidade}
                                  </span>
                                </p>
                              </div>

                              <button
                                type="button"
                                disabled={emOperacao}
                                onClick={() =>
                                  void reporProduto(
                                    item.id,
                                    qtdSugerida,
                                    'alerta'
                                  )
                                }
                                data-testid={`alert-repor-btn-${item.id}`}
                                className="flex min-h-[44px] w-full min-w-0 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#3D281E] px-3.5 py-2 text-center text-xs font-semibold leading-tight text-[#FAF4EC] transition-colors hover:bg-[#2F1E16] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:whitespace-nowrap"
                              >
                                {emOperacao ? (
                                  <>
                                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                                    <span>Repondo...</span>
                                  </>
                                ) : (
                                  <>
                                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                    <span>Repor na Vitrine</span>
                                  </>
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Fila 2: Pedir para Repor */}
                <div
                  data-testid="queue-pedir-compra"
                  className="flex w-full max-w-full min-w-0 flex-col justify-between rounded-2xl border border-[#C86D51]/45 bg-[#FBF6EF] p-3.5 shadow-vitra"
                >
                  <div className="min-w-0">
                    <div className="flex min-w-0 flex-wrap items-start justify-between gap-2 border-b border-[#DFD2C2]/80 pb-2.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#C86D51]/15 text-[#9A3F24]">
                          <ShoppingBag className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-display text-sm font-bold break-words text-[#2C1E18]">
                            Pedir para Repor ({filaPedirCompra.length})
                          </h3>
                          <p className="break-words text-[11px] text-[#6E584C]">
                            Terceirizados e revendas sem reserva interna
                          </p>
                        </div>
                      </div>

                      {(perfilAtivo.papel === 'gestao' ||
                        filaPedirCompra.length > 0) && (
                        <button
                          type="button"
                          onClick={() => void copiarListaReposicaoWhatsApp()}
                          data-testid="copy-whatsapp-list-btn"
                          className="flex min-h-[44px] w-full min-w-0 items-center justify-center gap-1.5 rounded-xl bg-[#C86D51] px-3 py-2 text-center text-xs font-semibold leading-tight text-[#FAF4EC] transition-colors hover:bg-[#B35A3E] sm:w-auto sm:whitespace-nowrap"
                        >
                          <Copy className="h-3.5 w-3.5 shrink-0" />
                          <span className="min-w-0 break-words">
                            Copiar lista para WhatsApp
                          </span>
                        </button>
                      )}
                    </div>

                    {filaPedirCompra.length === 0 ? (
                      <p className="py-4 text-center text-xs text-[#6E584C]">
                        Nenhum item pendente para encomenda/compra externa.
                      </p>
                    ) : (
                      <div className="mt-3 space-y-2.5">
                        {filaPedirCompra.map((item) => {
                          const emOperacao = Boolean(
                            produtosEmOperacao[item.id]
                          );
                          const recemRecebido =
                            alertaTempoRealDestaqueId === item.id;
                          const qtdPedir = Math.max(
                            1,
                            item.estoqueIdeal - item.quantidadeAtual
                          );
                          const tagOrigem =
                            item.origem === 'terceirizado' ||
                            item.categoria === 'salgados'
                              ? 'Terceirizado'
                              : item.quantidadeAtual === 0
                              ? 'Zerado'
                              : 'Sem reserva';

                          return (
                            <div
                              key={item.id}
                              data-testid={`alert-item-${item.id}`}
                              className={`flex min-w-0 flex-col gap-2.5 rounded-xl border bg-[#F2E9DF]/65 p-3 transition-all sm:flex-row sm:items-center sm:justify-between ${
                                recemRecebido
                                  ? 'border-[#C86D51] ring-2 ring-[#C86D51]/40'
                                  : 'border-[#DFD2C2]'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                  <p className="min-w-0 break-words text-sm font-bold leading-snug text-[#2C1E18]">
                                    {item.nome}
                                  </p>
                                  <span className="rounded-md bg-[#C86D51]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#9A3F24]">
                                    {tagOrigem}
                                  </span>
                                  {recemRecebido && (
                                    <span className="rounded-md bg-[#B53A22] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#FAF4EC]">
                                      Tempo real
                                    </span>
                                  )}
                                </div>
                                <p className="mt-1 flex flex-wrap items-center gap-x-1.5 font-mono text-xs font-semibold tabular-nums text-[#4A3228]">
                                  <span>
                                    Atual: {item.quantidadeAtual} {item.unidade}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    Meta: {item.estoqueIdeal} {item.unidade}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-[#9A3F24]">
                                    Pedir: +{qtdPedir} {item.unidade}
                                  </span>
                                </p>
                              </div>

                              <button
                                type="button"
                                disabled={emOperacao}
                                onClick={() =>
                                  void reporProduto(
                                    item.id,
                                    qtdPedir,
                                    'alerta'
                                  )
                                }
                                data-testid={`alert-repor-btn-${item.id}`}
                                className="flex min-h-[44px] w-full min-w-0 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#3D281E] px-3.5 py-2 text-center text-xs font-semibold leading-tight text-[#FAF4EC] transition-colors hover:bg-[#2F1E16] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:whitespace-nowrap"
                              >
                                {emOperacao ? (
                                  <>
                                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                                    <span>Repondo...</span>
                                  </>
                                ) : (
                                  <>
                                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                    <span className="min-w-0 break-words">
                                      Confirmar Chegada / Repor
                                    </span>
                                  </>
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </section>
          ) : (
            <button
              type="button"
              onClick={() => selecionarAba('vitrine')}
              data-testid="compact-urgent-alerts-bar"
              className="animate-urgent-pulse flex min-h-[44px] w-full max-w-full min-w-0 items-center justify-between gap-2 overflow-hidden rounded-2xl border border-[#B53A22]/45 bg-[#FCE8E4] px-3.5 py-2.5 text-left text-xs font-semibold text-[#7F2312] shadow-vitra transition-colors hover:bg-[#F9D8D1]"
            >
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#B53A22]" />
                <span className="min-w-0 truncate">
                  {totalAlertas}{' '}
                  {totalAlertas === 1
                    ? 'item em alerta na vitrine'
                    : 'itens em alerta na vitrine'}
                  :{' '}
                  {alertasReposicao
                    .slice(0, 2)
                    .map((i) => i.nome)
                    .join(', ')}
                </span>
              </span>
              <span className="shrink-0 whitespace-nowrap rounded-lg bg-[#B53A22] px-2.5 py-1.5 text-[11px] font-bold text-[#FAF4EC]">
                Ver Vitrine
              </span>
            </button>
          ))}

        {/* Toast de retorno operacional */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            data-testid="app-toast"
            className={`animate-toast-slide-in flex w-full max-w-full min-w-0 items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold shadow-vitra ${
              toast.tipo === 'sucesso'
                ? 'border-[#4E7A58]/35 bg-[#E7F2EA] text-[#2A4C32]'
                : toast.tipo === 'alerta'
                ? 'border-[#B45309]/35 bg-[#FBF0D9] text-[#854D0E]'
                : 'border-[#B53A22]/35 bg-[#FCE8E4] text-[#9A2F1B]'
            }`}
          >
            <div className="flex min-w-0 flex-1 items-center gap-2">
              {toast.tipo === 'sucesso' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              <span className="min-w-0 break-words">{toast.texto}</span>
            </div>
            <button
              type="button"
              onClick={limparToast}
              aria-label="Fechar aviso"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-black/5"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {children}
      </main>

      {/* Modal amigável quando notificações estão bloqueadas no navegador */}
      {modalNotificacaoBloqueadaAberto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-notif-titulo"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2C1E18]/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] p-5 shadow-vitra-lg">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FCE8E4] text-[#B53A22]">
                  <Lock className="h-5 w-5" />
                </div>
                <h2
                  id="modal-notif-titulo"
                  className="font-display text-lg font-bold text-[#2C1E18]"
                >
                  Notificações bloqueadas
                </h2>
              </div>
              <button
                type="button"
                onClick={fecharModalNotificacaoBloqueada}
                aria-label="Fechar janela"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#6E584C] hover:bg-[#EDE0D1]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-sm leading-relaxed text-[#4A3228]">
              As notificações estão bloqueadas pelo navegador. Para receber
              alertas no celular quando os produtos acabarem, toque no ícone de
              cadeado ao lado do endereço (URL) do navegador, permita as{' '}
              <strong>Notificações</strong> e recarregue a página.
            </p>

            <button
              type="button"
              onClick={fecharModalNotificacaoBloqueada}
              className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#4A3228] px-4 py-2.5 text-sm font-semibold text-[#FAF4EC] hover:bg-[#3D281E]"
            >
              Entendi
            </button>
          </div>
        </div>
      )}

      {/* Barra inferior mobile para uso com o polegar (Thumb-Zone) */}
      <nav
        aria-label="Navegação móvel"
        data-testid="mobile-bottom-nav"
        className="fixed bottom-0 inset-x-0 z-40 w-full max-w-full border-t border-[#3D281E] bg-[#4A3228] pb-[env(safe-area-inset-bottom)] text-[#FAF4EC] shadow-vitra md:hidden"
      >
        <div className="mx-auto flex h-16 w-full max-w-lg items-center justify-between gap-2 px-4">
          {abasPermitidas.map((aba) => {
            const cfg = ABAS_CONFIG[aba];
            const Icone = cfg.Icone;
            const ativa = abaAtiva === aba;
            return (
              <button
                key={aba}
                type="button"
                aria-current={ativa ? 'page' : undefined}
                onClick={() => selecionarAba(aba)}
                data-testid={`mobile-nav-${aba}`}
                className={`relative flex h-12 min-h-[44px] flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 transition-colors ${
                  ativa
                    ? 'bg-[#3D281E] font-semibold text-[#FAF4EC]'
                    : 'text-[#D9C8B8] hover:text-[#FAF4EC]'
                }`}
              >
                <div className="relative flex items-center justify-center">
                  <Icone
                    className={`h-5 w-5 shrink-0 ${
                      ativa ? 'text-[#E39A81]' : ''
                    }`}
                  />
                  {aba === 'vitrine' && totalAlertas > 0 && (
                    <span
                      data-testid="mobile-nav-vitrine-badge"
                      aria-label={`${totalAlertas} alertas de reposição`}
                      className="absolute -right-3 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#C86D51] px-1 font-mono text-[10px] font-bold tabular-nums text-[#FAF4EC]"
                    >
                      {totalAlertas}
                    </span>
                  )}
                </div>
                <span className="whitespace-nowrap text-xs leading-none">
                  {cfg.rotuloMobile}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
