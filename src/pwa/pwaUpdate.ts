import { useSyncExternalStore } from 'react';
import { registerSW } from 'virtual:pwa-register';

export interface EstadoAtualizacaoPwa {
  novaVersaoDisponivel: boolean;
  atualizando: boolean;
}

const INTERVALO_VERIFICACAO_SW_MS = 60 * 1000;
const ATRASO_AUTO_RELOAD_MS = 2500;

let estadoAtual: EstadoAtualizacaoPwa = {
  novaVersaoDisponivel: false,
  atualizando: false,
};

const ouvintes = new Set<() => void>();

let inicializado = false;
let verificandoAtualizacao = false;
let recarregandoPagina = false;
let reloadDisparado = false;
let timerAutoReload: number | null = null;
let timerIntervaloVerificacaoSw: number | null = null;
let swRegistrationAtual: ServiceWorkerRegistration | undefined;
let swScriptUrlAtual = '/sw.js';
let dispararUpdateSw: ((reloadPage?: boolean) => Promise<void>) | null = null;

function emitirMudanca(): void {
  ouvintes.forEach((ouvinte) => ouvinte());
}

function definirEstado(parcial: Partial<EstadoAtualizacaoPwa>): void {
  const proximo: EstadoAtualizacaoPwa = {
    ...estadoAtual,
    ...parcial,
  };
  if (
    proximo.novaVersaoDisponivel === estadoAtual.novaVersaoDisponivel &&
    proximo.atualizando === estadoAtual.atualizando
  ) {
    return;
  }
  estadoAtual = proximo;
  emitirMudanca();
}

function limparTimerAutoReload(): void {
  if (timerAutoReload !== null && typeof window !== 'undefined') {
    window.clearTimeout(timerAutoReload);
    timerAutoReload = null;
  }
}

function usuarioInteragindoComFormulario(): boolean {
  if (typeof document === 'undefined') return false;
  // Modal aberto ou contagem em lote em preenchimento: nunca recarregar sozinho
  // (evita perder números digitados); o operador usa o botão Atualizar.
  if (
    document.querySelector('[role="dialog"]') ||
    document.querySelector('[data-testid="contagem-form"]')
  ) {
    return true;
  }
  const el = document.activeElement;
  if (!el) return false;
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    return !el.readOnly && !el.disabled;
  }
  if (el instanceof HTMLSelectElement) {
    return !el.disabled;
  }
  return el instanceof HTMLElement && el.isContentEditable;
}

function agendarAutoReloadSeOcioso(): void {
  if (typeof window === 'undefined' || recarregandoPagina) return;
  limparTimerAutoReload();

  if (usuarioInteragindoComFormulario()) {
    return;
  }

  timerAutoReload = window.setTimeout(() => {
    timerAutoReload = null;
    if (!usuarioInteragindoComFormulario()) {
      aplicarAtualizacaoPwa();
    }
  }, ATRASO_AUTO_RELOAD_MS);
}

function sinalizarNovaVersaoDisponivel(): void {
  if (recarregandoPagina) return;
  definirEstado({ novaVersaoDisponivel: true });
  agendarAutoReloadSeOcioso();
}

function executarReloadUnico(): void {
  if (typeof window === 'undefined' || reloadDisparado) return;
  reloadDisparado = true;
  window.location.reload();
}

export function aplicarAtualizacaoPwa(): void {
  if (typeof window === 'undefined' || recarregandoPagina) return;
  recarregandoPagina = true;
  limparTimerAutoReload();
  definirEstado({ novaVersaoDisponivel: true, atualizando: true });

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener(
      'controllerchange',
      () => {
        executarReloadUnico();
      },
      { once: true }
    );
  }

  try {
    swRegistrationAtual?.waiting?.postMessage({ type: 'SKIP_WAITING' });
  } catch {
    // Ignora falha ao enviar mensagem para Service Worker em espera
  }

  if (dispararUpdateSw) {
    void dispararUpdateSw(true).finally(() => {
      executarReloadUnico();
    });
    window.setTimeout(() => {
      executarReloadUnico();
    }, 600);
    return;
  }

  executarReloadUnico();
}

export async function verificarAtualizacaoServiceWorker(): Promise<void> {
  if (
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !swRegistrationAtual ||
    verificandoAtualizacao ||
    recarregandoPagina
  ) {
    return;
  }

  if (swRegistrationAtual.installing || !navigator.onLine) {
    return;
  }

  verificandoAtualizacao = true;
  try {
    const resposta = await fetch(swScriptUrlAtual, {
      cache: 'no-store',
    });

    if (resposta.status === 200) {
      await swRegistrationAtual.update();
      if (swRegistrationAtual.waiting && navigator.serviceWorker.controller) {
        sinalizarNovaVersaoDisponivel();
      }
    }
  } catch {
    // Silencioso quando offline ou em oscilação momentânea de rede móvel
  } finally {
    verificandoAtualizacao = false;
  }
}

export function iniciarAtualizacaoAutomaticaPwa(): void {
  if (
    inicializado ||
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    !('serviceWorker' in navigator)
  ) {
    return;
  }

  inicializado = true;
  const tinhaControllerInicial = Boolean(navigator.serviceWorker.controller);

  // Quando o novo SW ativa via skipWaiting() + clientsClaim(), sinaliza a nova versão
  // e agenda reload seguro apenas se o operador não estiver preenchendo formulário/modal.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (recarregandoPagina) {
      executarReloadUnico();
      return;
    }
    if (tinhaControllerInicial) {
      sinalizarNovaVersaoDisponivel();
    }
  });

  dispararUpdateSw = registerSW({
    immediate: true,
    onNeedRefresh() {
      sinalizarNovaVersaoDisponivel();
    },
    onRegisteredSW(swUrl, registration) {
      swScriptUrlAtual = swUrl || '/sw.js';
      swRegistrationAtual = registration;

      if (!registration) return;

      if (registration.waiting && navigator.serviceWorker.controller) {
        sinalizarNovaVersaoDisponivel();
      }

      void verificarAtualizacaoServiceWorker();

      if (timerIntervaloVerificacaoSw !== null) {
        window.clearInterval(timerIntervaloVerificacaoSw);
      }
      timerIntervaloVerificacaoSw = window.setInterval(() => {
        if (document.visibilityState === 'visible') {
          void verificarAtualizacaoServiceWorker();
        }
      }, INTERVALO_VERIFICACAO_SW_MS);
    },
  });

  // iOS (Tela de Início) e Android: verifica imediatamente ao voltar do segundo plano
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void verificarAtualizacaoServiceWorker();
      if (estadoAtual.novaVersaoDisponivel) {
        agendarAutoReloadSeOcioso();
      }
    }
  });

  window.addEventListener('pageshow', (event) => {
    if (event.persisted || document.visibilityState === 'visible') {
      void verificarAtualizacaoServiceWorker();
    }
  });

  window.addEventListener('online', () => {
    void verificarAtualizacaoServiceWorker();
  });

  // Pausa o auto-reload se o operador começar a digitar uma contagem e retoma ao sair do campo
  document.addEventListener('focusin', () => {
    if (estadoAtual.novaVersaoDisponivel && usuarioInteragindoComFormulario()) {
      limparTimerAutoReload();
    }
  });

  document.addEventListener('focusout', () => {
    if (estadoAtual.novaVersaoDisponivel) {
      window.setTimeout(() => {
        if (
          estadoAtual.novaVersaoDisponivel &&
          !usuarioInteragindoComFormulario()
        ) {
          agendarAutoReloadSeOcioso();
        }
      }, 300);
    }
  });
}

function inscrever(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte);
  return () => {
    ouvintes.delete(ouvinte);
  };
}

function obterSnapshot(): EstadoAtualizacaoPwa {
  return estadoAtual;
}

export function usePwaUpdate() {
  const estado = useSyncExternalStore(inscrever, obterSnapshot, obterSnapshot);
  return {
    novaVersaoDisponivel: estado.novaVersaoDisponivel,
    atualizando: estado.atualizando,
    atualizarAgora: aplicarAtualizacaoPwa,
  };
}
