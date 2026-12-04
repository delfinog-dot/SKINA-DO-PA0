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
  Loader2,
  Lock,
  LogOut,
  PackagePlus,
  RefreshCw,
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
import { NOME_CLIENTE_LOJA, NOME_SISTEMA } from '../../data/seedData.ts';
import { descreverSugestaoAlertaReposicao } from '../../domain/vitraEngine.ts';
import { usePwaUpdate } from '../../pwa/pwaUpdate.ts';
import { useDialogAcessivel } from '../../utils/a11yHooks.ts';

export function PwaUpdateBanner({ comSafeAreaTopo = false }: { comSafeAreaTopo?: boolean }) {
  const { novaVersaoDisponivel, atualizando, atualizarAgora } = usePwaUpdate();

  if (!novaVersaoDisponivel) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="pwa-update-banner"
      className={`w-full max-w-full border-b border-[#3D281E] bg-[#2C1E18] px-4 pb-2 text-[#FAF4EC] ${
        comSafeAreaTopo
          ? 'pt-[calc(env(safe-area-inset-top)+0.5rem)]'
          : 'pt-2'
      }`}
    >
      <div className="mx-auto flex w-full max-w-6xl min-w-0 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2 text-xs font-semibold sm:text-sm">
          <RefreshCw
            className={`h-4 w-4 shrink-0 text-[#E39A81] ${
              atualizando ? 'animate-spin' : ''
            }`}
          />
          <span className="min-w-0 break-words">Nova versão disponível</span>
        </div>
        <button
          type="button"
          onClick={atualizarAgora}
          disabled={atualizando}
          data-testid="pwa-update-btn"
          className="inline-flex min-h-[44px] shrink-0 touch-manipulation items-center justify-center rounded-xl bg-[#C86D51] px-4 py-2 text-xs font-bold text-[#FAF4EC] transition-colors hover:bg-[#B35A3E] active:bg-[#9A4B32] disabled:opacity-70"
        >
          Atualizar
        </button>
      </div>
    </div>
  );
}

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

  // [ATEN-04] Escape, bloqueio de scroll e retorno de foco no modal de notificação bloqueada
  useDialogAcessivel({
    aberto: modalNotificacaoBloqueadaAberto,
    onFechar: fecharModalNotificacaoBloqueada,
  });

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

  const rotuloAriaNotificacao =
    permissaoNotificacao === 'granted'
      ? 'Notificações de celular ativas'
      : permissaoNotificacao === 'denied'
      ? 'Notificações bloqueadas no navegador — toque para instruções'
      : 'Ativar notificações no celular';

  return (
    <div className="min-h-screen min-h-[100dvh] w-full max-w-full overflow-x-hidden bg-[#F2E9DF] text-[#2C1E18]">
      {/* Cabeçalho Cacau/Espresso (#4A3228) com Safe Area do iPhone e controles compactos */}
      <div className="sticky top-0 z-30 w-full max-w-full">
        <header className="w-full max-w-full border-b border-[#3D281E] bg-[#4A3228] pb-2.5 pl-[max(0px,env(safe-area-inset-left))] pr-[max(0px,env(safe-area-inset-right))] pt-[calc(env(safe-area-inset-top)+0.75rem)] text-[#FAF4EC] shadow-vitra">
        <div className="mx-auto flex min-h-[44px] w-full max-w-6xl items-center justify-between gap-2 px-4 sm:gap-3 sm:px-6">
          {/* Zona 1: Marca Vitra + ponto sutil de atividade quando online */}
          <div className="flex min-w-0 flex-1 items-center gap-2 md:flex-initial">
            <span
              data-testid="brand-wordmark"
              className="font-brand truncate text-xl font-bold tracking-tight text-[#FAF4EC]"
            >
              {NOME_SISTEMA}
            </span>
            {!semConexaoSincronizacao && (
              <span
                aria-hidden="true"
                title="Sincronizado"
                className="h-2 w-2 shrink-0 rounded-full bg-[#68A678]"
              />
            )}
            <span className="hidden truncate text-xs font-medium text-[#D9C8B8] sm:inline">
              {NOME_CLIENTE_LOJA}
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
                    <span className="text-xs font-bold tabular-nums text-[#FDBA9F]">
                      ({totalAlertas})
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zona 3: Controles compactos de sino/som, operador e botão Sair */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <span
              data-testid="header-user-context"
              className="mr-1 hidden whitespace-nowrap text-xs text-[#D9C8B8] lg:inline"
            >
              {perfilAtivo.nome}
            </span>

            <button
              type="button"
              onClick={() => void ativarAlertasCelular()}
              data-testid="enable-mobile-alerts-btn"
              aria-label={rotuloAriaNotificacao}
              title={rotuloAriaNotificacao}
              className={`relative flex min-h-[44px] min-w-[44px] shrink-0 touch-manipulation items-center justify-center rounded-xl border transition-colors ${
                permissaoNotificacao === 'granted'
                  ? 'border-[#68A678]/45 bg-[#3D281E] text-[#9FE0AC] hover:bg-[#2F1E16]'
                  : permissaoNotificacao === 'denied'
                  ? 'border-[#FDBA9F]/35 bg-[#3D281E] text-[#FDBA9F] hover:bg-[#2F1E16]'
                  : 'border-[#FAF4EC]/15 bg-[#3D281E]/75 text-[#D9C8B8] hover:bg-[#2F1E16] hover:text-[#FAF4EC]'
              }`}
            >
              {permissaoNotificacao === 'granted' ? (
                <BellRing className="h-4 w-4 shrink-0" />
              ) : permissaoNotificacao === 'denied' ? (
                <BellOff className="h-4 w-4 shrink-0" />
              ) : (
                <Bell className="h-4 w-4 shrink-0" />
              )}
              {permissaoNotificacao === 'granted' && (
                <span
                  aria-hidden="true"
                  className="absolute right-2.5 top-2.5 h-1.5 w-1.5 rounded-full bg-[#68A678]"
                />
              )}
            </button>

            <button
              type="button"
              onClick={alternarSomAlertas}
              data-testid="toggle-alert-sound-btn"
              aria-pressed={estado.somAlertasAtivo}
              aria-label={
                estado.somAlertasAtivo
                  ? 'Desativar som de alertas'
                  : 'Ativar som de alertas'
              }
              title={
                estado.somAlertasAtivo
                  ? 'Som de alertas ligado'
                  : 'Som de alertas desligado'
              }
              className={`flex min-h-[44px] min-w-[44px] shrink-0 touch-manipulation items-center justify-center rounded-xl border transition-colors ${
                estado.somAlertasAtivo
                  ? 'border-[#E39A81]/40 bg-[#3D281E] text-[#F5B89E] hover:bg-[#2F1E16]'
                  : 'border-[#FAF4EC]/15 bg-[#3D281E]/60 text-[#A89485] hover:bg-[#2F1E16] hover:text-[#FAF4EC]'
              }`}
            >
              {estado.somAlertasAtivo ? (
                <Volume2 className="h-4 w-4 shrink-0" />
              ) : (
                <VolumeX className="h-4 w-4 shrink-0" />
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={saindo}
              data-testid="logout-btn"
              className="flex min-h-[44px] min-w-[44px] shrink-0 touch-manipulation items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#FAF4EC]/20 bg-[#3D281E] px-3 py-2 text-xs font-semibold text-[#FAF4EC] transition-colors hover:bg-[#2F1E16] active:bg-[#241610] disabled:opacity-50 sm:px-3.5"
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
        <PwaUpdateBanner />
      </div>

      {/* Banner único e discreto exibido apenas quando sem conexão */}
      {semConexaoSincronizacao && (
        <div
          role="alert"
          data-testid="offline-banner"
          className="w-full max-w-full border-b border-[#B53A22]/30 bg-[#FCE8E4] px-4 py-2 text-[#7F2312]"
        >
          <div className="mx-auto flex w-full max-w-6xl min-w-0 items-center justify-center gap-2 text-center text-xs font-semibold">
            <WifiOff className="h-3.5 w-3.5 shrink-0 text-[#B53A22]" />
            <span className="min-w-0 break-words">{MENSAGEM_SEM_CONEXAO}</span>
          </div>
        </div>
      )}

      {/* Conteúdo Principal */}
      <main className="mx-auto w-full max-w-6xl overflow-x-hidden space-y-4 px-4 pb-[calc(env(safe-area-inset-bottom)+6.25rem)] pt-4 sm:px-6 sm:pt-5 md:pb-8">
        {/* Painel de Reposição enxuto em 2 filas com listas divide-y e até 1 badge por item */}
        {totalAlertas > 0 &&
          (abaAtiva === 'vitrine' ? (
            <section
              aria-label="Filas operacionais de reposição da vitrine"
              data-testid="urgent-alerts-banner"
              className="w-full max-w-full min-w-0 overflow-hidden rounded-2xl border border-[#B53A22]/35 bg-[#FCE8E4]/75 p-3.5 shadow-vitra sm:p-4"
            >
              {/* Cabeçalho compacto clicável no mobile */}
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
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#B53A22] text-[#FAF4EC]">
                    <AlertTriangle className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold leading-tight break-words text-[#7F2312]">
                      Painel de Reposição
                    </p>
                    <p
                      data-testid="mobile-alerts-summary"
                      className="mt-0.5 truncate text-xs font-medium tabular-nums text-[#9A2F1B]"
                    >
                      Retirar ({filaRetirarVitrine.length}) · Pedir (
                      {filaPedirCompra.length})
                    </p>
                  </div>
                </div>

                <span className="inline-flex min-h-[44px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#B53A22]/25 bg-[#FBF6EF] px-2.5 py-1 text-xs font-semibold text-[#7F2312]">
                  <span>
                    {painelAlertasExpandidoMobile ? 'Ocultar' : 'Ver itens'}
                  </span>
                  {painelAlertasExpandidoMobile ? (
                    <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                  )}
                </span>
              </button>

              {/* Cabeçalho enxuto em desktop */}
              <div className="hidden min-w-0 items-center justify-between gap-2.5 md:flex">
                <div className="flex min-w-0 items-center gap-2">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#B53A22] text-[#FAF4EC]">
                    <AlertTriangle className="h-4 w-4" />
                  </div>
                  <h2 className="text-sm font-bold leading-snug break-words text-[#7F2312] tabular-nums">
                    Painel de Reposição ({totalAlertas})
                  </h2>
                </div>
                <span className="text-xs font-medium tabular-nums text-[#9A2F1B]">
                  Retirar: {filaRetirarVitrine.length} · Pedir:{' '}
                  {filaPedirCompra.length}
                </span>
              </div>

              <div
                id="queues-reposicao-panel"
                className={`${
                  painelAlertasExpandidoMobile ? 'mt-3 grid' : 'hidden'
                } max-h-[75dvh] w-full max-w-full min-w-0 grid-cols-1 gap-3 overflow-y-auto overscroll-contain md:mt-3 md:grid md:max-h-none md:grid-cols-2 md:overflow-visible`}
              >
                {/* Fila 1: Retirar para Vitrine */}
                <div
                  data-testid="queue-retirar-vitrine"
                  className="flex w-full max-w-full min-w-0 flex-col rounded-xl border border-[#DFD2C2] bg-[#FBF6EF] px-3.5 py-3"
                >
                  <div className="flex min-w-0 items-center gap-2 border-b border-[#E6DACB] pb-2">
                    <PackagePlus className="h-4 w-4 shrink-0 text-[#4A3228]" />
                    <h3 className="min-w-0 break-words text-xs font-bold uppercase tracking-wide text-[#2C1E18] tabular-nums">
                      Retirar para Vitrine ({filaRetirarVitrine.length})
                    </h3>
                  </div>

                  {filaRetirarVitrine.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#6E584C]">
                      Nenhum item aguardando retirada interna.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E6DACB]">
                      {filaRetirarVitrine.map((item) => {
                        const emOperacao = Boolean(
                          produtosEmOperacao[item.id]
                        );
                        const sugestao =
                          descreverSugestaoAlertaReposicao(item);
                        const badgeMotivo =
                          item.quantidadeAtual === 0
                            ? 'Zerado'
                            : item.quantidadeAtual <= item.estoqueMinimo
                            ? 'Crítico'
                            : 'Solicitado';

                        return (
                          <div
                            key={item.id}
                            data-testid={`alert-item-${item.id}`}
                            className="flex min-w-0 max-w-full flex-col gap-3 py-3 first:pt-2.5 last:pb-0.5 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                <p className="min-w-0 break-words text-sm font-semibold leading-snug text-[#2C1E18]">
                                  {item.nome}
                                </p>
                                <span className="inline-flex items-center rounded-full border border-[#B53A22]/25 bg-[#FCE8E4] px-2 py-0.5 text-[11px] font-medium text-[#9A2F1B]">
                                  {badgeMotivo}
                                </span>
                              </div>
                              <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs font-medium tabular-nums text-[#6E584C]">
                                <span>
                                  Atual:{' '}
                                  <strong className="font-semibold text-[#2C1E18]">
                                    {item.quantidadeAtual} {item.unidade}
                                  </strong>
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  Mín: {item.estoqueMinimo} {item.unidade}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-semibold text-[#9A2F1B]">
                                  {sugestao.rotuloAcao}
                                </span>
                              </p>
                            </div>

                            <button
                              type="button"
                              disabled={emOperacao}
                              onClick={() =>
                                void reporProduto(
                                  item.id,
                                  sugestao.quantidadeParaConfirmar,
                                  'alerta'
                                )
                              }
                              data-testid={`alert-repor-btn-${item.id}`}
                              className="inline-flex min-h-[44px] w-full min-w-0 shrink-0 touch-manipulation items-center justify-center gap-1.5 rounded-lg border border-[#3D281E]/15 bg-[#4A3228] px-3 py-2 text-xs sm:w-auto font-semibold text-[#FAF4EC] transition-colors hover:bg-[#3D281E] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {emOperacao ? (
                                <>
                                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                                  <span>Repondo...</span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                  <span className="whitespace-nowrap">
                                    Repor na Vitrine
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

                {/* Fila 2: Pedir para Repor */}
                <div
                  data-testid="queue-pedir-compra"
                  className="flex w-full max-w-full min-w-0 flex-col rounded-xl border border-[#DFD2C2] bg-[#FBF6EF] px-3.5 py-3"
                >
                  <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-[#E6DACB] pb-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <ShoppingBag className="h-4 w-4 shrink-0 text-[#9A3F24]" />
                      <h3 className="min-w-0 break-words text-xs font-bold uppercase tracking-wide text-[#2C1E18] tabular-nums">
                        Pedir para Repor ({filaPedirCompra.length})
                      </h3>
                    </div>

                    {(perfilAtivo.papel === 'gestao' ||
                      filaPedirCompra.length > 0) && (
                      <button
                        type="button"
                        onClick={() => void copiarListaReposicaoWhatsApp()}
                        data-testid="copy-whatsapp-list-btn"
                        className="inline-flex min-h-[44px] w-full min-w-0 touch-manipulation items-center justify-center gap-1.5 rounded-lg bg-[#C86D51] px-3 py-2 text-xs sm:w-auto font-semibold text-[#FAF4EC] transition-colors hover:bg-[#B35A3E]"
                      >
                        <Copy className="h-3.5 w-3.5 shrink-0" />
                        <span className="min-w-0 break-words">
                          Copiar p/ WhatsApp
                        </span>
                      </button>
                    )}
                  </div>

                  {filaPedirCompra.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#6E584C]">
                      Nenhum item pendente para pedido externo.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E6DACB]">
                      {filaPedirCompra.map((item) => {
                        const emOperacao = Boolean(
                          produtosEmOperacao[item.id]
                        );
                        const sugestao =
                          descreverSugestaoAlertaReposicao(item);
                        const badgeMotivo =
                          item.origem === 'terceirizado' ||
                          item.categoria === 'salgados'
                            ? 'Terceirizado'
                            : 'Sem reserva';

                        return (
                          <div
                            key={item.id}
                            data-testid={`alert-item-${item.id}`}
                            className="flex min-w-0 max-w-full flex-col gap-3 py-3 first:pt-2.5 last:pb-0.5 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                <p className="min-w-0 break-words text-sm font-semibold leading-snug text-[#2C1E18]">
                                  {item.nome}
                                </p>
                                <span className="inline-flex items-center rounded-full border border-[#C86D51]/30 bg-[#C86D51]/12 px-2 py-0.5 text-[11px] font-medium text-[#9A3F24]">
                                  {badgeMotivo}
                                </span>
                              </div>
                              <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs font-medium tabular-nums text-[#6E584C]">
                                <span>
                                  Atual:{' '}
                                  <strong className="font-semibold text-[#2C1E18]">
                                    {item.quantidadeAtual} {item.unidade}
                                  </strong>
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  Meta: {item.estoqueIdeal} {item.unidade}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-semibold text-[#9A3F24]">
                                  {sugestao.rotuloAcao}
                                </span>
                              </p>
                            </div>

                            <button
                              type="button"
                              disabled={emOperacao}
                              onClick={() =>
                                void reporProduto(
                                  item.id,
                                  sugestao.quantidadeParaConfirmar,
                                  'alerta'
                                )
                              }
                              data-testid={`alert-repor-btn-${item.id}`}
                              className="inline-flex min-h-[44px] w-full min-w-0 shrink-0 touch-manipulation items-center justify-center gap-1.5 rounded-lg border border-[#3D281E]/15 bg-[#4A3228] px-3 py-2 text-xs sm:w-auto font-semibold text-[#FAF4EC] transition-colors hover:bg-[#3D281E] disabled:cursor-not-allowed disabled:opacity-50"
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
            </section>
          ) : (
            <button
              type="button"
              onClick={() => selecionarAba('vitrine')}
              data-testid="compact-urgent-alerts-bar"
              className="flex min-h-[44px] w-full max-w-full min-w-0 items-center justify-between gap-2 overflow-hidden rounded-2xl border border-[#B53A22]/35 bg-[#FCE8E4] px-3.5 py-2.5 text-left text-xs font-semibold text-[#7F2312] shadow-vitra transition-colors hover:bg-[#F9D8D1]"
            >
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#B53A22]" />
                <span className="min-w-0 truncate tabular-nums">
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

        {/* Toast de retorno operacional (nunca duplica o banner de offline) */}
        {toast && toast.texto !== MENSAGEM_SEM_CONEXAO && (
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
              className="-mr-2 flex min-h-[44px] min-w-[44px] shrink-0 touch-manipulation items-center justify-center rounded-lg hover:bg-black/5"
            >
              <X className="h-4 w-4" />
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
          className="fixed inset-0 z-50 flex h-[100dvh] max-h-[100dvh] items-center justify-center overflow-hidden bg-[#2C1E18]/50 p-4 pt-[max(1rem,env(safe-area-inset-top))] backdrop-blur-xs"
        >
          <div className="max-h-[90dvh] w-full max-w-md space-y-4 overflow-y-auto overscroll-contain rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] shadow-vitra-lg">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FCE8E4] text-[#B53A22]">
                  <Lock className="h-5 w-5" />
                </div>
                <h2
                  id="modal-notif-titulo"
                  className="min-w-0 break-words text-base font-bold text-[#2C1E18]"
                >
                  Notificações bloqueadas
                </h2>
              </div>
              <button
                type="button"
                onClick={fecharModalNotificacaoBloqueada}
                aria-label="Fechar janela"
                className="flex min-h-[44px] min-w-[44px] shrink-0 touch-manipulation items-center justify-center rounded-xl text-[#6E584C] hover:bg-[#EDE0D1]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-sm leading-relaxed text-[#4A3228]">
              As notificações estão bloqueadas pelo navegador. Para receber
              alertas no celular quando os produtos acabarem, toque no ícone de
              cadeado ao lado do endereço do navegador, permita{' '}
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
        className="fixed bottom-0 inset-x-0 z-40 w-full max-w-full border-t border-[#3D281E] bg-[#4A3228] pb-[max(0.25rem,env(safe-area-inset-bottom))] pl-[max(0px,env(safe-area-inset-left))] pr-[max(0px,env(safe-area-inset-right))] text-[#FAF4EC] shadow-vitra md:hidden"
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
                      className="absolute -right-3 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#C86D51] px-1 text-[10px] font-bold tabular-nums text-[#FAF4EC]"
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
