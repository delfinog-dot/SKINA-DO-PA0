/// <reference lib="webworker" />

import { clientsClaim } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import {
  cleanupOutdatedCaches,
  precacheAndRoute,
  type PrecacheEntry,
} from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { NetworkFirst } from 'workbox-strategies';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<PrecacheEntry | string>;
};

const ICONE_PADRAO = '/pwa-192x192.png';
const BADGE_MONOCROMATICO = '/pwa-badge-96x96.png';
const TAG_PERIODIC_SYNC_CONTAGEM = 'vitra-lembrete-contagem-periodico';

interface DadosNotificacaoSw {
  tipo?: 'alerta_item' | 'lembrete_contagem' | 'pos_balanco';
  abaDestino?: 'vitrine' | 'contagem';
  aba?: 'vitrine' | 'contagem';
  urlDestino?: string;
  produtoId?: string;
  alertaId?: string | null;
  setor?: string | null;
  turno?: 'manha' | 'tarde';
  gravidade?: 'atencao' | 'critico' | 'zerado';
}

interface PayloadPushVitra {
  title?: string;
  titulo?: string;
  body?: string;
  corpo?: string;
  tag?: string;
  icon?: string;
  badge?: string;
  renotify?: boolean;
  actions?: Array<{ action: string; title: string }>;
  data?: DadosNotificacaoSw;
}

self.skipWaiting();
clientsClaim();

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

registerRoute(
  ({ request }) => request.mode === 'navigate',
  new NetworkFirst({
    cacheName: 'vitra-html-shell',
    networkTimeoutSeconds: 3,
    fetchOptions: {
      cache: 'no-store',
    },
    plugins: [
      new ExpirationPlugin({
        maxEntries: 5,
        maxAgeSeconds: 60 * 60 * 24 * 7,
      }),
    ],
  }),
  'GET'
);

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    void self.skipWaiting();
  }
});

// ============================================================================
// 1. CLIQUE NA NOTIFICAÇÃO -> DEEP LINK DIRETO PARA O ITEM EM FALTA OU BALANÇO
// ============================================================================
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const dados = (event.notification.data ?? {}) as DadosNotificacaoSw;
  const produtoId =
    typeof dados.produtoId === 'string' && dados.produtoId.trim() !== ''
      ? dados.produtoId.trim()
      : undefined;
  const alertaId =
    typeof dados.alertaId === 'string' && dados.alertaId.trim() !== ''
      ? dados.alertaId.trim()
      : null;
  const turno =
    dados.turno === 'manha' || dados.turno === 'tarde'
      ? dados.turno
      : undefined;

  const ehLembreteContagem =
    dados.tipo === 'lembrete_contagem' ||
    event.action === 'abrir_balanco' ||
    (!produtoId && Boolean(turno));

  const urlDestino = new URL(
    dados.urlDestino || '/',
    self.location.origin
  );
  if (urlDestino.origin !== self.location.origin) {
    urlDestino.href = new URL('/', self.location.origin).href;
  }
  if (ehLembreteContagem) {
    urlDestino.searchParams.set('lembreteContagem', turno ?? 'manha');
  } else if (produtoId) {
    urlDestino.searchParams.set('alertaItem', produtoId);
    if (alertaId) {
      urlDestino.searchParams.set('alertaId', alertaId);
    } else {
      urlDestino.searchParams.delete('alertaId');
    }
  }
  const urlAbsoluta = urlDestino.href;

  const mensagemCliente = ehLembreteContagem
    ? {
        type: 'VITRA_ABRIR_BALANCO' as const,
        turno: turno ?? 'manha',
      }
    : produtoId
    ? {
        type: 'VITRA_FOCAR_ITEM' as const,
        produtoId,
        alertaId,
      }
    : null;

  event.waitUntil(
    (async () => {
      const janelas = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      const mesmaOrigem = janelas.filter((client) => {
        try {
          return new URL(client.url).origin === self.location.origin;
        } catch {
          return false;
        }
      });

      const alvo =
        mesmaOrigem.find((c) => c.focused) ??
        mesmaOrigem.find((c) => c.visibilityState === 'visible') ??
        mesmaOrigem[0];

      if (alvo) {
        if ('focus' in alvo && typeof alvo.focus === 'function') {
          try {
            await alvo.focus();
          } catch {
            // Safari iOS em transição de foco pode ignorar focus() se já estiver trazendo o PWA
          }
        }
        if (mensagemCliente) {
          alvo.postMessage(mensagemCliente);
        } else if ('navigate' in alvo && typeof alvo.navigate === 'function') {
          await alvo.navigate(urlAbsoluta).catch(() => undefined);
        }
        return;
      }

      if (typeof self.clients.openWindow === 'function') {
        await self.clients.openWindow(urlAbsoluta);
      }
    })()
  );
});

// ============================================================================
// 2. WEB PUSH (SUPABASE EDGE FUNCTION + pg_cron QUANDO CONFIGURADO)
// ============================================================================
self.addEventListener('push', (event) => {
  let payload: PayloadPushVitra = {};
  if (event.data) {
    try {
      payload = event.data.json() as PayloadPushVitra;
    } catch {
      payload = { body: event.data.text() };
    }
  }

  const titulo = payload.titulo || payload.title || 'Vitra · Skina do Pão';
  const corpo =
    payload.corpo ||
    payload.body ||
    'Há uma atualização operacional pendente na vitrine.';
  const dados = payload.data ?? {};
  const tag =
    payload.tag ||
    (dados.produtoId
      ? `vitra-alerta-${dados.produtoId}`
      : 'vitra-notificacao-push');

  const opcoes: NotificationOptions & {
    renotify?: boolean;
    actions?: Array<{ action: string; title: string }>;
  } = {
    body: corpo,
    tag,
    icon: payload.icon || ICONE_PADRAO,
    badge: payload.badge || BADGE_MONOCROMATICO,
    renotify: payload.renotify ?? true,
    data: dados,
    ...(payload.actions && payload.actions.length > 0
      ? { actions: payload.actions }
      : {}),
  };

  event.waitUntil(self.registration.showNotification(titulo, opcoes));
});

// ============================================================================
// 3. PERIODIC BACKGROUND SYNC (ANDROID CHROME/EDGE PWA INSTALADO)
// ============================================================================
function formatarDataLocalSw(dt: Date): string {
  const ano = dt.getFullYear();
  const mes = String(dt.getMonth() + 1).padStart(2, '0');
  const dia = String(dt.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

interface PeriodicSyncEventLike extends ExtendableEvent {
  readonly tag: string;
}

self.addEventListener('periodicsync', ( rawEvent ) => {
  const event = rawEvent as PeriodicSyncEventLike;
  if (event.tag !== TAG_PERIODIC_SYNC_CONTAGEM) return;

  event.waitUntil(
    (async () => {
      // Se já houver janela aberta do Vitra, o agendador principal do cliente gerencia
      // com precisão (incluindo checagem de contagem já concluída no turno).
      const janelas = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });
      if (janelas.length > 0) {
        for (const win of janelas) {
          win.postMessage({ type: 'VITRA_VERIFICAR_LEMBRETES_CONTAGEM' });
        }
        return;
      }

      const agora = new Date();
      const minutosDia = agora.getHours() * 60 + agora.getMinutes();
      const janelaManha = minutosDia >= 9 * 60 && minutosDia <= 9 * 60 + 45;
      const janelaTarde = minutosDia >= 15 * 60 && minutosDia <= 15 * 60 + 45;
      if (!janelaManha && !janelaTarde) return;

      const turno: 'manha' | 'tarde' = janelaManha ? 'manha' : 'tarde';
      const dataIso = formatarDataLocalSw(agora);
      const tag = `vitra-lembrete-contagem-${dataIso}-${turno}`;

      const existentes = await self.registration.getNotifications({ tag });
      if (existentes.length > 0) return;

      const rotuloTurno = turno === 'manha' ? 'Manhã' : 'Tarde';
      const opcoes: NotificationOptions & {
        renotify?: boolean;
        actions?: Array<{ action: string; title: string }>;
      } = {
        body: `Hora da contagem da ${rotuloTurno} — Conferir saldos da vitrine e estoque.`,
        tag,
        icon: ICONE_PADRAO,
        badge: BADGE_MONOCROMATICO,
        renotify: false,
        actions: [
          { action: 'abrir_balanco', title: `Abrir Balanço (${rotuloTurno})` },
        ],
        data: {
          tipo: 'lembrete_contagem',
          abaDestino: 'contagem',
          aba: 'contagem',
          urlDestino: `/?lembreteContagem=${turno}`,
          turno,
        },
      };

      await self.registration.showNotification(
        `⏰ Contagem da ${rotuloTurno} · Vitra`,
        opcoes
      );
    })()
  );
});
