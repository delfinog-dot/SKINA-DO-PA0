import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  ClipboardCheck,
<<<<<<< HEAD
  Contrast,
=======
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
  Loader2,
  Lock,
  LogOut,
  Minus,
  Package,
  Plus,
  RefreshCw,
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
import {
  TAMANHO_FONTE_GESTAO_MAXIMO,
  TAMANHO_FONTE_GESTAO_MINIMO,
} from '../../domain/vitraEngine.ts';
import { usePwaUpdate } from '../../pwa/pwaUpdate.ts';
import { useDialogAcessivel } from '../../utils/a11yHooks.ts';

export function PwaUpdateBanner({
  comSafeAreaTopo = false,
}: {
  comSafeAreaTopo?: boolean;
}) {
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
      <div className="mx-auto flex w-full max-w-5xl min-w-0 items-center justify-between gap-3">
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
    Icone: typeof BellRing;
  }
> = {
  vitrine: {
    rotulo: 'Painel de Reposição',
    rotuloMobile: 'Alertas',
    Icone: BellRing,
  },
  estoque: {
    rotulo: 'Estoque (Lista)',
    rotuloMobile: 'Estoque',
    Icone: Package,
  },
  contagem: {
    rotulo: 'Balanço & Conferência',
    rotuloMobile: 'Balanço',
    Icone: ClipboardCheck,
  },
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    perfilAtivo,
    semConexaoSincronizacao,
    abaAtiva,
    abasPermitidas,
    selecionarAba,
    logout,
    alertasReposicao,
    toast,
    limparToast,
    estado,
    permissaoNotificacao,
    modalNotificacaoBloqueadaAberto,
    ativarAlertasCelular,
    fecharModalNotificacaoBloqueada,
    alternarSomAlertas,
    acessibilidadeVisual,
    ajustarTamanhoFonteGestao,
<<<<<<< HEAD
    alternarContrasteAcessibilidade,
=======
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
  } = useBakery();

  const [saindo, setSaindo] = useState<boolean>(false);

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
    <div
      data-testid="app-shell-root"
      data-a11y-gestao={
        acessibilidadeVisual.fonteGrandeAtiva ? 'ativa' : 'padrao'
      }
<<<<<<< HEAD
      data-a11y-contraste={
        acessibilidadeVisual.altoContrasteAtivo ? 'ativo' : 'padrao'
      }
      className={`min-h-screen min-h-[100dvh] w-full max-w-full overflow-x-hidden bg-[#F2E9DF] text-[#2C1E18] ${
        acessibilidadeVisual.fonteGrandeAtiva ? 'vitra-a11y-gestao' : ''
      } ${
        acessibilidadeVisual.altoContrasteAtivo ? 'vitra-a11y-contraste' : ''
=======
      className={`min-h-screen min-h-[100dvh] w-full max-w-full overflow-x-hidden bg-[#F2E9DF] text-[#2C1E18] ${
        acessibilidadeVisual.fonteGrandeAtiva ? 'vitra-a11y-gestao' : ''
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
      }`}
    >
      {/* Cabeçalho Cacau/Espresso (#4A3228) com Safe Area */}
      <div className="sticky top-0 z-30 w-full max-w-full">
        <header className="w-full max-w-full border-b border-[#3D281E] bg-[#4A3228] pb-2.5 pl-[max(0px,env(safe-area-inset-left))] pr-[max(0px,env(safe-area-inset-right))] pt-[calc(env(safe-area-inset-top)+0.75rem)] text-[#FAF4EC] shadow-vitra">
          <div className="mx-auto flex min-h-[44px] w-full max-w-5xl min-w-0 flex-wrap items-center justify-between gap-2 px-3 sm:flex-nowrap sm:gap-3 sm:px-6">
            {/* Zona 1: Marca Vitra */}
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

            {/* Zona 2: Navegação principal em 3 telas (tablet & desktop) */}
            <nav
              aria-label="Navegação principal"
              data-testid="desktop-top-nav"
              className="hidden min-w-0 items-center gap-3 md:flex lg:gap-5"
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
                      <span className="rounded-full bg-[#C86D51] px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-[#FAF4EC]">
                        {totalAlertas}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Zona 3: Controles compactos de sino/som, perfil e Sair */}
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

      {/* Banner único quando sem conexão */}
      {semConexaoSincronizacao && (
        <div
          role="alert"
          data-testid="offline-banner"
          className="w-full max-w-full border-b border-[#B53A22]/30 bg-[#FCE8E4] px-4 py-2 text-[#7F2312]"
        >
          <div className="mx-auto flex w-full max-w-5xl min-w-0 items-center justify-center gap-2 text-center text-xs font-semibold">
            <WifiOff className="h-3.5 w-3.5 shrink-0 text-[#B53A22]" />
            <span className="min-w-0 break-words">{MENSAGEM_SEM_CONEXAO}</span>
          </div>
        </div>
      )}

<<<<<<< HEAD
      {/* Controle de escala de fonte e leitura/contraste disponível para Gestão e Equipe Balcão */}
=======
      {/* Controle de escala e alto contraste exclusivo da Gestão */}
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
      {acessibilidadeVisual.exibirControleFonte && (
        <div
          data-testid="barra-acessibilidade-gestao"
          className="w-full max-w-full overflow-x-hidden border-b border-[#C9B59F] bg-[#EFE4D6] px-3 py-2 sm:px-6"
        >
<<<<<<< HEAD
          <div className="mx-auto flex w-full max-w-5xl min-w-0 flex-wrap items-center justify-between gap-2">
=======
          <div className="mx-auto flex w-full max-w-5xl min-w-0 items-center">
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
            <div
              role="group"
              aria-label={`Tamanho da fonte: ${acessibilidadeVisual.tamanhoFontePx}px`}
              data-testid="controle-tamanho-fonte-gestao"
              className="inline-flex w-fit max-w-full min-w-0 items-center gap-1 rounded-xl border border-[#8C735F] bg-[#FFFDF9] p-1"
            >
              <button
                type="button"
                onClick={() => ajustarTamanhoFonteGestao(1)}
                disabled={
                  acessibilidadeVisual.tamanhoFontePx >=
                  TAMANHO_FONTE_GESTAO_MAXIMO
                }
                aria-label={`Aumentar fonte (atual ${acessibilidadeVisual.tamanhoFontePx}px)`}
                data-testid="aumentar-fonte-gestao-btn"
                className="inline-flex h-12 min-h-[48px] min-w-[48px] w-12 shrink-0 touch-manipulation items-center justify-center rounded-lg bg-[#2C1A12] text-white transition-colors hover:bg-[#1E110B] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
              <span
                aria-live="polite"
                data-testid="rotulo-controle-fonte-gestao"
                className="min-w-[4rem] px-2 text-center text-xs font-bold text-[#2C1E18]"
              >
                Fonte
              </span>
              <button
                type="button"
                onClick={() => ajustarTamanhoFonteGestao(-1)}
                disabled={
                  acessibilidadeVisual.tamanhoFontePx <=
                  TAMANHO_FONTE_GESTAO_MINIMO
                }
                aria-label={`Diminuir fonte (atual ${acessibilidadeVisual.tamanhoFontePx}px)`}
                data-testid="diminuir-fonte-gestao-btn"
                className="inline-flex h-12 min-h-[48px] min-w-[48px] w-12 shrink-0 touch-manipulation items-center justify-center rounded-lg bg-[#2C1A12] text-white transition-colors hover:bg-[#1E110B] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Minus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
<<<<<<< HEAD

            <button
              type="button"
              onClick={alternarContrasteAcessibilidade}
              aria-pressed={acessibilidadeVisual.altoContrasteAtivo}
              data-testid="alternar-contraste-leitura-btn"
              className={`inline-flex min-h-[48px] max-w-full min-w-0 touch-manipulation items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                acessibilidadeVisual.altoContrasteAtivo
                  ? 'border-[#1E110B] bg-[#2C1A12] text-white hover:bg-[#1E110B]'
                  : 'border-[#8C735F] bg-[#FFFDF9] text-[#2C1E18] hover:bg-[#F5ECE2]'
              }`}
            >
              <Contrast className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words whitespace-normal leading-tight">
                {acessibilidadeVisual.altoContrasteAtivo
                  ? 'Alto contraste: Ativo'
                  : 'Alto contraste'}
              </span>
              <span
                aria-hidden="true"
                className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums ${
                  acessibilidadeVisual.altoContrasteAtivo
                    ? 'bg-white/15 text-white'
                    : 'bg-[#EDE0D1] text-[#2C1E18]'
                }`}
              >
                {acessibilidadeVisual.tamanhoFontePx}px
              </span>
            </button>
=======
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
          </div>
        </div>
      )}

      {/* Conteúdo Principal otimizado para leitura em lista no celular */}
<<<<<<< HEAD
      <main className="mx-auto w-full max-w-5xl min-w-0 space-y-3.5 overflow-x-hidden px-3 pb-[calc(env(safe-area-inset-bottom)+7.25rem)] pt-3.5 sm:space-y-4 sm:px-6 sm:pt-5 md:pb-8">
=======
      <main className="mx-auto w-full max-w-5xl min-w-0 space-y-3.5 overflow-x-hidden px-3 pb-[calc(env(safe-area-inset-bottom)+6.5rem)] pt-3.5 sm:space-y-4 sm:px-6 sm:pt-5 md:pb-8">
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
        {/* Aviso compacto nas telas de Estoque e Balanço quando há alertas pendentes */}
        {totalAlertas > 0 && abaAtiva !== 'vitrine' && (
          <button
            type="button"
            onClick={() => selecionarAba('vitrine')}
            data-testid="compact-urgent-alerts-bar"
            className="flex min-h-[44px] w-full max-w-full min-w-0 flex-wrap items-center justify-between gap-2 overflow-hidden rounded-2xl border border-[#B53A22]/35 bg-[#FCE8E4] px-3 py-2.5 text-left text-xs font-semibold text-[#7F2312] shadow-vitra transition-colors hover:bg-[#F9D8D1] sm:flex-nowrap sm:px-3.5"
          >
            <span className="flex min-w-0 flex-1 items-start gap-2 sm:items-center">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B53A22] sm:mt-0" />
              <span className="min-w-0 break-words whitespace-normal leading-snug tabular-nums">
                {totalAlertas}{' '}
                {totalAlertas === 1
                  ? 'alerta de reposição'
                  : 'alertas de reposição'}
                :{' '}
                {alertasReposicao
                  .slice(0, 2)
                  .map((i) => i.nome)
                  .join(', ')}
              </span>
            </span>
            <span className="shrink-0 rounded-lg bg-[#9A2F1B] px-2.5 py-1.5 text-[11px] font-bold text-[#FAF4EC]">
              Ver Alertas
            </span>
          </button>
        )}

        {/* Toast operacional */}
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

      {/* Modal amigável quando notificações estão bloqueadas */}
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
              alertas no celular quando os produtos ficarem críticos, toque no
              ícone de cadeado ao lado do endereço do navegador, permita{' '}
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

      {/* Barra inferior mobile de 3 telas para uso com o polegar (Thumb-Zone) */}
      <nav
        aria-label="Navegação móvel"
        data-testid="mobile-bottom-nav"
<<<<<<< HEAD
        className="fixed bottom-0 inset-x-0 z-40 w-full max-w-full overflow-visible border-t border-[#3D281E] bg-[#4A3228] pb-[max(0.25rem,env(safe-area-inset-bottom))] pl-[max(0px,env(safe-area-inset-left))] pr-[max(0px,env(safe-area-inset-right))] text-[#FAF4EC] shadow-vitra md:hidden"
      >
        <div
          className={`mx-auto grid w-full max-w-lg min-w-0 grid-cols-3 items-center gap-1 overflow-visible px-2.5 sm:gap-1.5 sm:px-3 ${
            acessibilidadeVisual.fonteGrandeAtiva
              ? 'min-h-[5.25rem] py-1.5'
              : 'min-h-[4.5rem] py-1.5'
=======
        className="fixed bottom-0 inset-x-0 z-40 w-full max-w-full border-t border-[#3D281E] bg-[#4A3228] pb-[max(0.25rem,env(safe-area-inset-bottom))] pl-[max(0px,env(safe-area-inset-left))] pr-[max(0px,env(safe-area-inset-right))] text-[#FAF4EC] shadow-vitra md:hidden"
      >
        <div
          className={`mx-auto grid w-full max-w-lg min-w-0 grid-cols-3 items-center gap-1 px-2.5 sm:gap-1.5 sm:px-3 ${
            acessibilidadeVisual.fonteGrandeAtiva
              ? 'min-h-[4.75rem] py-1'
              : 'min-h-[4rem] py-1'
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
          }`}
        >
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
<<<<<<< HEAD
                className={`relative flex min-h-[54px] min-w-0 flex-col items-center justify-center gap-1 overflow-visible rounded-xl px-1 pb-1.5 pt-2.5 transition-colors ${
=======
                className={`relative flex min-h-[48px] min-w-0 flex-col items-center justify-center gap-1 overflow-hidden rounded-xl px-1 py-1 transition-colors ${
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
                  ativa
                    ? 'bg-[#3D281E] font-semibold text-[#FAF4EC]'
                    : 'text-[#D9C8B8] hover:text-[#FAF4EC]'
                }`}
              >
<<<<<<< HEAD
                <div className="relative inline-flex items-center justify-center overflow-visible px-2">
=======
                <div className="relative flex items-center justify-center">
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
                  <Icone
                    className={`h-5 w-5 shrink-0 ${
                      ativa ? 'text-[#E39A81]' : ''
                    }`}
                  />
                  {aba === 'vitrine' && totalAlertas > 0 && (
                    <span
                      data-testid="mobile-nav-vitrine-badge"
                      aria-label={`${totalAlertas} alertas de reposição`}
<<<<<<< HEAD
                      className="absolute -right-2 -top-2 z-10 inline-flex items-center justify-center rounded-full border border-[#2C1E18]/50 bg-[#C86D51] px-1.5 py-0.5 text-[10px] font-extrabold leading-none tabular-nums text-[#FAF4EC] shadow-xs"
=======
                      className="absolute -right-3.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#C86D51] px-1 text-[10px] font-bold tabular-nums text-[#FAF4EC]"
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
                    >
                      {totalAlertas}
                    </span>
                  )}
                </div>
                <span className="max-w-full min-w-0 break-words text-center text-[11px] leading-tight">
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
