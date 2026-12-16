/**
 * Utilitário leve de aviso sonoro (Web Audio API), Web Notifications API ricas
 * com Deep Link, detecção iOS/Safari PWA e Periodic Background Sync para alertas
 * de reposição e lembretes programados de contagem (09:00 e 15:00).
 */

import {
  BADGE_MONOCROMATICO_NOTIFICACAO_VITRA,
  ICONE_NOTIFICACAO_VITRA,
  type AcaoRapidaNotificacaoVitra,
  type DadosDeepLinkNotificacaoVitra,
  type PayloadNotificacaoNativaVitra,
} from '../domain/vitraEngine.ts';

export type StatusPermissaoNotificacao =
  | 'granted'
  | 'denied'
  | 'default'
  | 'unsupported';

export const TAG_PERIODIC_SYNC_CONTAGEM = 'vitra-lembrete-contagem-periodico';

export interface OpcoesNotificacaoRicaVitra {
  tag?: string;
  icon?: string;
  badge?: string;
  renotify?: boolean;
  actions?: ReadonlyArray<AcaoRapidaNotificacaoVitra>;
  data?: DadosDeepLinkNotificacaoVitra;
  onClickFallback?: (dados?: DadosDeepLinkNotificacaoVitra) => void;
}

export interface DiagnosticoSuporteNotificacaoMobile {
  statusPermissao: StatusPermissaoNotificacao;
  ehDispositivoIos: boolean;
  ehModoStandalonePwa: boolean;
  exigeAdicionarATelaDeInicioIos: boolean;
  suportaServiceWorkerNotification: boolean;
  suportaPeriodicBackgroundSync: boolean;
  suportaWebPush: boolean;
}

export function detectarModoStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  if (typeof window.matchMedia === 'function') {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches
    );
  }
  return false;
}

export function detectarDispositivoIos(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iPad|iPhone|iPod/i.test(ua)) return true;
  return (
    navigator.platform === 'MacIntel' &&
    typeof navigator.maxTouchPoints === 'number' &&
    navigator.maxTouchPoints > 1
  );
}

export function obterStatusNotificacao(): StatusPermissaoNotificacao {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function diagnosticarSuporteNotificacaoMobile(): DiagnosticoSuporteNotificacaoMobile {
  const ehDispositivoIos = detectarDispositivoIos();
  const ehModoStandalonePwa = detectarModoStandalonePwa();
  const statusPermissao = obterStatusNotificacao();
  const temSw =
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
  const suportaServiceWorkerNotification =
    temSw &&
    typeof ServiceWorkerRegistration !== 'undefined' &&
    'showNotification' in ServiceWorkerRegistration.prototype;
  const suportaPeriodicBackgroundSync =
    temSw &&
    typeof ServiceWorkerRegistration !== 'undefined' &&
    'periodicSync' in ServiceWorkerRegistration.prototype;
  const suportaWebPush =
    temSw && typeof window !== 'undefined' && 'PushManager' in window;

  return {
    statusPermissao,
    ehDispositivoIos,
    ehModoStandalonePwa,
    exigeAdicionarATelaDeInicioIos:
      ehDispositivoIos &&
      !ehModoStandalonePwa &&
      statusPermissao === 'unsupported',
    suportaServiceWorkerNotification,
    suportaPeriodicBackgroundSync,
    suportaWebPush,
  };
}

export async function solicitarPermissaoNotificacao(): Promise<StatusPermissaoNotificacao> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    // Compatível tanto com a assinatura moderna baseada em Promise quanto com callback legado WebKit
    const res = await new Promise<NotificationPermission>((resolve) => {
      let resolvido = false;
      const finalizar = (perm: NotificationPermission) => {
        if (!resolvido) {
          resolvido = true;
          resolve(perm);
        }
      };
      try {
        const retorno = Notification.requestPermission(finalizar);
        if (retorno && typeof retorno.then === 'function') {
          retorno.then(finalizar).catch(() => finalizar(Notification.permission));
        }
      } catch {
        finalizar(Notification.permission);
      }
    });
    return res;
  } catch {
    return Notification.permission;
  }
}

interface PeriodicSyncManagerLike {
  register: (tag: string, options?: { minInterval: number }) => Promise<void>;
}

/**
 * Registra Periodic Background Sync no Service Worker (Android Chrome/Edge PWA instalado)
 * para auxiliar os lembretes de contagem mesmo em segundo plano. Ignorado silenciosamente
 * em navegadores sem suporte (Safari/iOS, Firefox ou sem permissão periodic-background-sync).
 */
export async function tentarRegistrarPeriodicSyncContagem(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return false;
  }
  try {
    const reg = (await navigator.serviceWorker.getRegistration()) as
      | (ServiceWorkerRegistration & {
          periodicSync?: PeriodicSyncManagerLike;
        })
      | undefined;
    if (!reg?.periodicSync || typeof reg.periodicSync.register !== 'function') {
      return false;
    }

    if ('permissions' in navigator && navigator.permissions?.query) {
      const perm = await navigator.permissions
        .query({
          name: 'periodic-background-sync' as PermissionName,
        })
        .catch(() => null);
      if (perm && perm.state !== 'granted') {
        return false;
      }
    }

    await reg.periodicSync.register(TAG_PERIODIC_SYNC_CONTAGEM, {
      minInterval: 3 * 60 * 60 * 1000, // 3 horas
    });
    return true;
  } catch {
    return false;
  }
}

function criarFallbackConstructorNotification(
  titulo: string,
  corpo: string,
  opcoes: OpcoesNotificacaoRicaVitra
): boolean {
  try {
    const instancia = new Notification(titulo, {
      body: corpo,
      tag: opcoes.tag ?? 'vitra-reposicao',
      silent: false,
      icon: opcoes.icon ?? ICONE_NOTIFICACAO_VITRA,
      badge: opcoes.badge ?? BADGE_MONOCROMATICO_NOTIFICACAO_VITRA,
      data: opcoes.data,
    });
    instancia.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignora
      }
      instancia.close();
      opcoes.onClickFallback?.(opcoes.data);
    };
    return true;
  } catch {
    return false;
  }
}

/**
 * Dispara notificação nativa local rica no celular/navegador se autorizada.
 * Prioriza ServiceWorkerRegistration.showNotification() (obrigatório no Chrome Android e iOS Home Screen PWA)
 * com fallback resiliente caso `actions` não seja aceito em implementações específicas,
 * e usa `new Notification(...)` apenas como fallback em navegadores desktop sem SW ativo.
 */
export function dispararNotificacaoNativa(
  titulo: string,
  corpo: string,
  tagOuOpcoes?: string | OpcoesNotificacaoRicaVitra
): boolean {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    Notification.permission !== 'granted'
  ) {
    return false;
  }

  const opcoes: OpcoesNotificacaoRicaVitra =
    typeof tagOuOpcoes === 'string'
      ? { tag: tagOuOpcoes }
      : tagOuOpcoes ?? {};

  const tagFinal = opcoes.tag ?? 'vitra-reposicao';
  const iconFinal = opcoes.icon ?? ICONE_NOTIFICACAO_VITRA;
  const badgeFinal = opcoes.badge ?? BADGE_MONOCROMATICO_NOTIFICACAO_VITRA;

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    void navigator.serviceWorker
      .getRegistration()
      .then(async (reg) => {
        if (reg && typeof reg.showNotification === 'function') {
          const baseSwOptions: NotificationOptions & {
            renotify?: boolean;
            actions?: ReadonlyArray<AcaoRapidaNotificacaoVitra>;
          } = {
            body: corpo,
            tag: tagFinal,
            silent: false,
            icon: iconFinal,
            badge: badgeFinal,
            ...(opcoes.renotify !== undefined
              ? { renotify: opcoes.renotify }
              : {}),
            ...(opcoes.data ? { data: opcoes.data } : {}),
            ...(opcoes.actions && opcoes.actions.length > 0
              ? { actions: opcoes.actions }
              : {}),
          };

          try {
            await reg.showNotification(titulo, baseSwOptions);
            return;
          } catch {
            // Safari iOS WebKit pode rejeitar options desconhecidas como `actions`: retenta limpo mantendo data + tag
            await reg.showNotification(titulo, {
              body: corpo,
              tag: tagFinal,
              silent: false,
              icon: iconFinal,
              badge: badgeFinal,
              ...(opcoes.data ? { data: opcoes.data } : {}),
            });
            return;
          }
        }
        criarFallbackConstructorNotification(titulo, corpo, opcoes);
      })
      .catch(() => {
        criarFallbackConstructorNotification(titulo, corpo, opcoes);
      });
    return true;
  }

  return criarFallbackConstructorNotification(titulo, corpo, opcoes);
}

/**
 * Helper direto para disparar um PayloadNotificacaoNativaVitra gerado pelo motor de domínio.
 */
export function dispararPayloadNotificacaoVitra(
  payload: PayloadNotificacaoNativaVitra,
  onClickFallback?: (dados?: DadosDeepLinkNotificacaoVitra) => void
): boolean {
  return dispararNotificacaoNativa(payload.titulo, payload.corpo, {
    tag: payload.tag,
    icon: payload.icon,
    badge: payload.badge,
    renotify: payload.renotify,
    actions: payload.actions,
    data: payload.data,
    onClickFallback,
  });
}

const INTERVALO_MINIMO_AVISO_SONORO_MS = 250;
let ultimoAvisoSonoroTs = 0;
let audioContextCompartilhado: AudioContext | null = null;

function obterAudioContextCompartilhado(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;

  if (
    !audioContextCompartilhado ||
    audioContextCompartilhado.state === 'closed'
  ) {
    audioContextCompartilhado = new AudioCtx();
  }
  if (audioContextCompartilhado.state === 'suspended') {
    void audioContextCompartilhado.resume().catch(() => undefined);
  }
  return audioContextCompartilhado;
}

/**
 * Emite um toque acústico curto e discreto via Web Audio API (sem arquivos MP3).
 * Reutiliza uma única instância de AudioContext com cooldown anti-spam para evitar
 * esgotar o limite de contextos de áudio em navegadores mobile, sendo silenciosamente
 * ignorado caso o navegador bloqueie áudio antes de gesto do usuário.
 */
export function tocarAvisoSonoroDiscreto(): void {
  if (typeof window === 'undefined') return;
  const agoraMs = Date.now();
  if (agoraMs - ultimoAvisoSonoroTs < INTERVALO_MINIMO_AVISO_SONORO_MS) {
    return;
  }
  ultimoAvisoSonoroTs = agoraMs;

  try {
    const ctx = obterAudioContextCompartilhado();
    if (!ctx) return;

    const agora = ctx.currentTime;

    const tocarNota = (freq: number, inicio: number, duracao: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, inicio);
      gain.gain.setValueAtTime(0.001, inicio);
      gain.gain.exponentialRampToValueAtTime(0.09, inicio + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, inicio + duracao);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(inicio);
      osc.stop(inicio + duracao);
      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // Ignora desconexão redundante
        }
      };
    };

    // Duas notas suaves (F5 -> A5) discretas de balcão
    tocarNota(698.46, agora, 0.16);
    tocarNota(880.0, agora + 0.14, 0.22);
  } catch {
    // Navegador sem suporte ou bloqueio de autoplay
  }
}
