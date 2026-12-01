/**
 * Utilitário leve de aviso sonoro (Web Audio API) e Web Notifications API
 * para alertas de reposição no celular / navegador de quem estiver logado.
 */

export type StatusPermissaoNotificacao =
  | 'granted'
  | 'denied'
  | 'default'
  | 'unsupported';

export function obterStatusNotificacao(): StatusPermissaoNotificacao {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function solicitarPermissaoNotificacao(): Promise<StatusPermissaoNotificacao> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const res = await Notification.requestPermission();
    return res;
  } catch {
    return Notification.permission;
  }
}

/** Dispara notificação nativa local no celular/navegador se autorizada. */
export function dispararNotificacaoNativa(
  titulo: string,
  corpo: string,
  tag?: string
): boolean {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    Notification.permission !== 'granted'
  ) {
    return false;
  }
  try {
    new Notification(titulo, {
      body: corpo,
      tag: tag ?? 'vitra-reposicao',
      silent: false,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Emite um toque acústico curto e discreto via Web Audio API (sem arquivos MP3).
 * Silenciosamente ignorado caso o navegador bloqueie áudio antes de gesto do usuário.
 */
export function tocarAvisoSonoroDiscreto(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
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
    };

    // Duas notas suaves (F5 -> A5) discretas de balcão
    tocarNota(698.46, agora, 0.16);
    tocarNota(880.0, agora + 0.14, 0.22);

    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 600);
  } catch {
    // Navegador sem suporte ou bloqueio de autoplay
  }
}
