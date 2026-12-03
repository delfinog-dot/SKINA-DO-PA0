import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  CategoriaProdutoVitrine,
  EstadoVitra,
  IconeProduto,
  ItemVitrineView,
  MovimentacaoVitrine,
  PapelUsuario,
  PerfilUsuario,
  ProdutoSkina,
  RegistroInventarioDiario,
  UnidadeVitrine,
} from '../types/bakery.ts';
import type {
  CategoriaProdutoDb,
  NivelAlertaDb,
  OrigemProdutoDb,
  UnidadeControleDb,
  UsuarioRow,
} from '../types/database.ts';
import {
  supabase,
  supabaseConfigurado,
} from '../lib/supabase.ts';
import {
  assinarVitrineTempoReal,
  atualizarProdutoVitrineNoBanco,
  cadastrarProdutoVitrineNoBanco,
  carregarUltimasConferenciasNoBanco,
  carregarVitrineCompleta,
  notificarMudancaVitrineBroadcast,
  obterPerfilAutenticado,
  registrarContagemDigitadaNoBanco,
  registrarReposicaoNoBanco,
  removerProdutoVitrineNoBanco,
  solicitarReposicaoNoBanco,
} from '../services/vitraService.ts';
import type {
  HistoricoConferenciaVitrine,
  ItemVitrineBancoCombinado,
} from '../services/vitraService.ts';
import {
  aplicarContagemDigitadaEmLista,
  aplicarReposicaoEmLista,
  calcularQuantidadeSugeridaReposicao,
  classificarStatusVitrine,
  gerarTextoListaWhatsApp,
  MENSAGEM_CAPACIDADE_BANDEJA_INVALIDA,
  montarTextoNotificacaoAlerta,
  montarVisaoVitrine,
  normalizarConfiguracaoBandejaProduto,
  obterAlertasReposicao,
  obterOrigemPadraoPorSetor,
  permiteBandejaProducaoPaes,
  reconciliarItemInventario,
  removerProdutoDeLista,
  validarParametrosEstoqueProduto,
} from '../domain/vitraEngine.ts';
import {
  comporTimestampDataContagemLocal,
  dataEhFutura,
  dataLocalIso,
  formatarDataBr,
  normalizarDataReferenciaIso,
} from '../utils/dataLocal.ts';
import {
  dispararNotificacaoNativa,
  obterStatusNotificacao,
  solicitarPermissaoNotificacao,
  tocarAvisoSonoroDiscreto,
} from '../utils/alertsAudio.ts';
import type { StatusPermissaoNotificacao } from '../utils/alertsAudio.ts';

const STORAGE_AUDIO_KEY = 'vitra_skina_som_alertas_v5';
export const MENSAGEM_SEM_CONEXAO =
  'Sem conexão com a internet — as alterações não foram sincronizadas';

export type AbaSistema = 'vitrine' | 'contagem';

export interface ToastMensagem {
  id: string;
  tipo: 'sucesso' | 'alerta' | 'erro';
  texto: string;
}

export interface ResumoVitrineContagem {
  criticos: number;
  atencao: number;
  abastecidos: number;
  total: number;
}

export interface NovoProdutoManualParams {
  nome: string;
  categoria: CategoriaProdutoVitrine;
  codigoPdv: string;
  codigoBarras?: string;
  unidade: UnidadeVitrine;
  saldoInicial: number;
  estoqueMinimo: number;
  estoqueIdeal: number;
  capacidadeBandeja: number | null;
  origemProduto: OrigemProdutoDb;
}

export interface ResultadoOperacaoVitrine<T = undefined> {
  ok: boolean;
  erro?: string;
  dados?: T;
}

interface BakeryContextValue {
  estado: EstadoVitra;
  online: boolean;
  semConexaoSincronizacao: boolean;
  carregandoSessao: boolean;
  carregandoVitrine: boolean;
  produtosEmOperacao: Record<string, boolean>;
  salvandoContagemLote: boolean;
  perfilAtivo: PerfilUsuario | null;
  abaAtiva: AbaSistema;
  abasPermitidas: AbaSistema[];
  itensVitrine: ItemVitrineView[];
  resumoVitrine: ResumoVitrineContagem;
  alertasReposicao: ItemVitrineView[];
  filaRetirarVitrine: ItemVitrineView[];
  filaPedirCompra: ItemVitrineView[];
  ultimasConferencias: HistoricoConferenciaVitrine[];
  alertaTempoRealDestaqueId: string | null;
  toast: ToastMensagem | null;
  permissaoNotificacao: StatusPermissaoNotificacao;
  modalNotificacaoBloqueadaAberto: boolean;

  // Sessão real Supabase Auth
  definirSessaoAutenticada: (
    usuarioDb: UsuarioRow,
    email?: string
  ) => Promise<void>;
  logout: () => Promise<void>;
  selecionarAba: (aba: AbaSistema) => void;

  // Alertas móveis + som
  ativarAlertasCelular: () => Promise<void>;
  fecharModalNotificacaoBloqueada: () => void;
  alternarSomAlertas: () => void;
  limparToast: () => void;
  notificar: (tipo: ToastMensagem['tipo'], texto: string) => void;

  // Operações exclusivas da Vitrine (somente por ação explícita; sem simulação offline)
  cadastrarProdutoManual: (
    params: NovoProdutoManualParams
  ) => Promise<ResultadoOperacaoVitrine>;
  editarProdutoManual: (
    produtoId: string,
    params: NovoProdutoManualParams
  ) => Promise<ResultadoOperacaoVitrine>;
  removerProdutoVitrine: (produtoId: string) => Promise<ResultadoOperacaoVitrine>;
  atualizarQuantidadeDireta: (
    produtoId: string,
    novaQuantidade: number
  ) => Promise<ResultadoOperacaoVitrine>;
  reporProduto: (
    produtoId: string,
    quantidade?: number,
    origem?: 'vitrine' | 'alerta'
  ) => Promise<ResultadoOperacaoVitrine>;
  solicitarReposicao: (
    produtoId: string,
    nivel?: NivelAlertaDb
  ) => Promise<ResultadoOperacaoVitrine>;
  copiarListaReposicaoWhatsApp: () => Promise<boolean>;

  // Contagem Digitada em Lote
  salvarContagemVitrine: (params: {
    dataReferencia: string;
    turno: 'abertura' | 'troca_turno' | 'fechamento';
    contagensPorProduto: Record<string, number>;
  }) => Promise<ResultadoOperacaoVitrine<RegistroInventarioDiario>>;
}

const BakeryContext = createContext<BakeryContextValue | null>(null);

function abasParaPapel(_papel: PapelUsuario): AbaSistema[] {
  return ['vitrine', 'contagem'];
}

function rotuloFuncaoPorPapel(papel: PapelUsuario): string {
  switch (papel) {
    case 'gestao':
      return 'Gestão';
    case 'producao':
      return 'Produção';
    default:
      return 'Balcão & Vitrine';
  }
}

function mapearUsuarioDbParaPerfil(
  usuario: UsuarioRow,
  email?: string
): PerfilUsuario {
  return {
    id: usuario.id,
    authUserId: usuario.auth_user_id,
    email,
    nome: usuario.nome,
    papel: usuario.papel,
    funcao: rotuloFuncaoPorPapel(usuario.papel),
  };
}

function mapearCategoriaDbParaUi(
  categoria: CategoriaProdutoDb
): CategoriaProdutoVitrine {
  switch (categoria) {
    case 'panificacao':
      return 'forno';
    case 'salgados_terceirizados':
      return 'salgados';
    case 'bolos_confeitaria':
      return 'confeitaria';
    case 'bebidas':
      return 'bebidas';
    default:
      return 'subprodutos';
  }
}

function mapearCategoriaUiParaDb(
  categoria: CategoriaProdutoVitrine
): CategoriaProdutoDb {
  switch (categoria) {
    case 'forno':
      return 'panificacao';
    case 'salgados':
      return 'salgados_terceirizados';
    case 'confeitaria':
      return 'bolos_confeitaria';
    case 'bebidas':
      return 'bebidas';
    default:
      return 'outros';
  }
}

function mapearUnidadeDbParaUi(unidade: UnidadeControleDb): UnidadeVitrine {
  if (unidade === 'bandeja') return 'bdj';
  return 'un';
}

function mapearUnidadeUiParaDb(unidade: UnidadeVitrine): UnidadeControleDb {
  if (unidade === 'bdj') return 'bandeja';
  return 'unidade';
}

function escolherIconePorProduto(
  nome: string,
  categoria: CategoriaProdutoDb
): IconeProduto {
  const n = nome
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (n.includes('queijo') && n.includes('pao')) return 'pao_queijo';
  if (n.includes('coxinha')) return 'coxinha';
  if (n.includes('enroladinho')) return 'enroladinho';
  if (n.includes('croissant')) return 'croissant';
  if (n.includes('bolo')) return 'bolo';
  if (n.includes('pao doce') || n.includes('rosca') || n.includes('sonho')) {
    return 'pao_doce';
  }
  if (n.includes('cafe')) return 'cafe';
  if (categoria === 'salgados_terceirizados') return 'coxinha';
  if (categoria === 'bolos_confeitaria') return 'bolo';
  if (categoria === 'bebidas') return 'suco';
  if (categoria === 'outros') return 'torrada';
  return 'pao_frances';
}

function mapearCombinadoBancoParaProdutoUi(
  item: ItemVitrineBancoCombinado
): ProdutoSkina {
  const origemFinal: ProdutoSkina['origem'] =
    item.produto.categoria === 'salgados_terceirizados'
      ? 'terceirizado'
      : item.produto.origem;
  const permiteBandeja = permiteBandejaProducaoPaes(
    item.produto.categoria,
    origemFinal
  );
  const unidade = permiteBandeja
    ? mapearUnidadeDbParaUi(item.produto.unidade_controle)
    : 'un';
  const capacidade =
    permiteBandeja &&
    item.produto.capacidade_bandeja !== null &&
    item.produto.capacidade_bandeja >= 1
      ? item.produto.capacidade_bandeja
      : null;
  const alertaAbertoAtivo =
    item.alertaAberto?.status === 'aberto' ? item.alertaAberto : null;

  return {
    id: item.produto.id,
    codigoPdv: item.produto.codigo_referencia,
    codigoBarras: '',
    nome: item.produto.nome,
    apelidos: [item.produto.nome.toLowerCase()],
    categoria: mapearCategoriaDbParaUi(item.produto.categoria),
    origem: origemFinal,
    icone: escolherIconePorProduto(item.produto.nome, item.produto.categoria),
    unidade,
    top15: true,
    equivalencia: {
      unidadeVenda: unidade,
      capacidadeBandeja: capacidade,
    },
    estoqueInicial: item.estoque.saldo_atual,
    quantidadeAtual: item.estoque.saldo_atual,
    estoqueMinimo: item.estoque.estoque_minimo,
    estoqueIdeal: item.estoque.estoque_ideal,
    loteReposicaoPadrao: Math.max(1, capacidade ?? 1),
    solicitacaoReposicaoAberta: alertaAbertoAtivo !== null,
    nivelAlertaAberto: alertaAbertoAtivo?.nivel ?? null,
    atualizadoEm: item.estoque.atualizado_em,
  };
}

function ehErroDeRede(erro: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return true;
  }
  const msg =
    erro instanceof Error ? erro.message.toLowerCase() : String(erro).toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('fetch failed') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('err_internet_disconnected') ||
    msg.includes('offline')
  );
}

function carregarPreferenciaSom(): boolean {
  try {
    const salvo = localStorage.getItem(STORAGE_AUDIO_KEY);
    if (salvo === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function BakeryProvider({ children }: { children: React.ReactNode }) {
  const [estado, setEstado] = useState<EstadoVitra>(() => ({
    produtos: [],
    movimentacoes: [],
    inventarios: [],
    somAlertasAtivo: carregarPreferenciaSom(),
  }));
  const [perfilAtivo, setPerfilAtivo] = useState<PerfilUsuario | null>(null);
  const [carregandoSessao, setCarregandoSessao] = useState<boolean>(
    () => supabaseConfigurado
  );
  const [carregandoVitrine, setCarregandoVitrine] = useState<boolean>(false);
  const [produtosEmOperacao, setProdutosEmOperacao] = useState<
    Record<string, boolean>
  >({});
  const [salvandoContagemLote, setSalvandoContagemLote] =
    useState<boolean>(false);
  const [ultimasConferencias, setUltimasConferencias] = useState<
    HistoricoConferenciaVitrine[]
  >([]);
  const [alertaTempoRealDestaqueId, setAlertaTempoRealDestaqueId] = useState<
    string | null
  >(null);
  const [abaAtiva, setAbaAtiva] = useState<AbaSistema>('vitrine');
  const [toast, setToast] = useState<ToastMensagem | null>(null);
  const [permissaoNotificacao, setPermissaoNotificacao] =
    useState<StatusPermissaoNotificacao>(obterStatusNotificacao);
  const [modalNotificacaoBloqueadaAberto, setModalNotificacaoBloqueadaAberto] =
    useState<boolean>(false);
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [falhaRedePendente, setFalhaRedePendente] = useState<boolean>(false);

  const estadoRef = useRef<EstadoVitra>(estado);
  estadoRef.current = estado;

  const perfilRef = useRef<PerfilUsuario | null>(perfilAtivo);
  perfilRef.current = perfilAtivo;

  const syncSeqRef = useRef<number>(0);
  const ultimaSeqAplicadaRef = useRef<number>(0);
  const syncDebounceTimerRef = useRef<number | null>(null);
  const alertasLocaisRecentesRef = useRef<Map<string, number>>(new Map());
  const alertasRemotosRecentesRef = useRef<Map<string, number>>(new Map());
  const saldosTempoRealRecentesRef = useRef<Map<string, number>>(new Map());
  const produtosOcupadosSyncRef = useRef<Set<string>>(new Set());

  const registrarAlertaLocalRecente = useCallback((chave: string) => {
    alertasLocaisRecentesRef.current.set(chave, Date.now());
  }, []);

  const foiAlertaGeradoLocalmente = useCallback((chave: string): boolean => {
    const ts = alertasLocaisRecentesRef.current.get(chave);
    if (!ts) return false;
    if (Date.now() - ts > 6000) {
      alertasLocaisRecentesRef.current.delete(chave);
      return false;
    }
    return true;
  }, []);

  const podeDispararNotificacaoRemota = useCallback(
    (chave: string): boolean => {
      const agora = Date.now();
      const ultimo = alertasRemotosRecentesRef.current.get(chave);
      if (ultimo && agora - ultimo < 3000) {
        return false;
      }
      alertasRemotosRecentesRef.current.set(chave, agora);
      return true;
    },
    []
  );

  const marcarProdutoOcupado = useCallback(
    (produtoId: string, ocupado: boolean) => {
      if (ocupado) {
        produtosOcupadosSyncRef.current.add(produtoId);
      } else {
        produtosOcupadosSyncRef.current.delete(produtoId);
      }
      setProdutosEmOperacao((prev) => {
        if (!ocupado) {
          const next = { ...prev };
          delete next[produtoId];
          return next;
        }
        return { ...prev, [produtoId]: true };
      });
    },
    []
  );

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_AUDIO_KEY,
        String(estado.somAlertasAtivo)
      );
    } catch {
      // ignora erro de armazenamento da preferência de áudio
    }
  }, [estado.somAlertasAtivo]);

  const notificar = useCallback(
    (tipo: ToastMensagem['tipo'], texto: string) => {
      setToast({ id: `t-${Date.now()}-${Math.random()}`, tipo, texto });
    },
    []
  );

  const limparToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!alertaTempoRealDestaqueId) return;
    const timer = window.setTimeout(
      () => setAlertaTempoRealDestaqueId(null),
      8000
    );
    return () => window.clearTimeout(timer);
  }, [alertaTempoRealDestaqueId]);

  const dispararAlertaCritico = useCallback(
    (titulo: string, corpo: string, tag?: string) => {
      notificar('alerta', `${titulo} — ${corpo}`);
      if (estadoRef.current.somAlertasAtivo) {
        tocarAvisoSonoroDiscreto();
      }
      if (obterStatusNotificacao() === 'granted') {
        dispararNotificacaoNativa(titulo, corpo, tag);
      }
    },
    [notificar]
  );

  const notificarAlertaProduto = useCallback(
    (item: ProdutoSkina, nivel?: NivelAlertaDb | null) => {
      const { titulo, corpo: body } = montarTextoNotificacaoAlerta(
        item,
        nivel
      );
      notificar('alerta', `${titulo} — ${body}`);
      if (estadoRef.current.somAlertasAtivo) {
        tocarAvisoSonoroDiscreto();
      }
      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification(titulo, {
            body,
            tag: `vitra-alerta-${item.id}`,
          });
        } catch {
          dispararNotificacaoNativa(titulo, body, `vitra-alerta-${item.id}`);
        }
      }
    },
    [notificar]
  );

  const sincronizarVitrineDoBanco = useCallback(
    async (mostrarLoader: boolean = false) => {
      if (!supabaseConfigurado) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setOnline(false);
        setFalhaRedePendente(true);
        return;
      }

      const seq = ++syncSeqRef.current;

      if (mostrarLoader) {
        setCarregandoVitrine(true);
      }

      try {
        const [listaCombinada, historicoConferencias] = await Promise.all([
          carregarVitrineCompleta(),
          carregarUltimasConferenciasNoBanco(120),
        ]);
        if (seq < ultimaSeqAplicadaRef.current) {
          return;
        }
        ultimaSeqAplicadaRef.current = seq;

        const produtosMapeados = listaCombinada.map(
          mapearCombinadoBancoParaProdutoUi
        );
        for (const p of produtosMapeados) {
          saldosTempoRealRecentesRef.current.set(p.id, p.quantidadeAtual);
        }
        setEstado((prev) => ({
          ...prev,
          produtos: produtosMapeados,
        }));
        setUltimasConferencias(historicoConferencias);
        setFalhaRedePendente(false);
      } catch (err) {
        if (ehErroDeRede(err)) {
          setFalhaRedePendente(true);
          notificar('erro', MENSAGEM_SEM_CONEXAO);
        } else {
          notificar(
            'erro',
            err instanceof Error
              ? err.message
              : 'Não foi possível carregar os itens da vitrine.'
          );
        }
      } finally {
        if (mostrarLoader) {
          setCarregandoVitrine(false);
        }
      }
    },
    [notificar]
  );

  const agendarSincronizacaoTempoReal = useCallback(() => {
    if (syncDebounceTimerRef.current !== null) {
      window.clearTimeout(syncDebounceTimerRef.current);
    }
    syncDebounceTimerRef.current = window.setTimeout(() => {
      syncDebounceTimerRef.current = null;
      void sincronizarVitrineDoBanco(false);
    }, 120);
  }, [sincronizarVitrineDoBanco]);

  useEffect(() => {
    return () => {
      if (syncDebounceTimerRef.current !== null) {
        window.clearTimeout(syncDebounceTimerRef.current);
        syncDebounceTimerRef.current = null;
      }
    };
  }, []);

  // Monitoramento real de online / offline + retorno de foco na aba (sem polling)
  useEffect(() => {
    const handleOnline = () => {
      setOnline(true);
      if (perfilRef.current && supabaseConfigurado) {
        void sincronizarVitrineDoBanco(false);
      } else {
        setFalhaRedePendente(false);
      }
    };
    const handleOffline = () => {
      setOnline(false);
      setFalhaRedePendente(true);
    };
    const handleVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        perfilRef.current &&
        supabaseConfigurado
      ) {
        void sincronizarVitrineDoBanco(false);
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [sincronizarVitrineDoBanco]);

  // Gerenciamento da sessão real via getSession() e onAuthStateChange()
  useEffect(() => {
    if (!supabaseConfigurado || !supabase) {
      setCarregandoSessao(false);
      return;
    }

    let cancelado = false;
    const client = supabase;

    const carregarSessaoUsuario = async (
      authUserId: string,
      email?: string
    ) => {
      const usuarioDb = await obterPerfilAutenticado(authUserId);
      if (cancelado) return;

      if (usuarioDb && usuarioDb.ativo) {
        setPerfilAtivo(mapearUsuarioDbParaPerfil(usuarioDb, email));
        await sincronizarVitrineDoBanco(true);
      } else {
        await client.auth.signOut();
        setPerfilAtivo(null);
      }
    };

    void (async () => {
      try {
        const {
          data: { session },
        } = await client.auth.getSession();

        if (cancelado) return;

        if (session?.user) {
          await carregarSessaoUsuario(session.user.id, session.user.email);
        }
      } catch (err) {
        if (!cancelado) {
          if (ehErroDeRede(err)) {
            setFalhaRedePendente(true);
          }
          setPerfilAtivo(null);
        }
      } finally {
        if (!cancelado) {
          setCarregandoSessao(false);
        }
      }
    })();

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        setPerfilAtivo(null);
        setAbaAtiva('vitrine');
        setUltimasConferencias([]);
        setEstado((prev) => ({
          ...prev,
          produtos: [],
          movimentacoes: [],
          inventarios: [],
        }));
        return;
      }

      if (
        (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') &&
        session?.user &&
        !perfilRef.current
      ) {
        void obterPerfilAutenticado(session.user.id)
          .then((usuarioDb) => {
            if (cancelado || !usuarioDb || !usuarioDb.ativo) return;
            setPerfilAtivo(
              mapearUsuarioDbParaPerfil(usuarioDb, session.user.email)
            );
            void sincronizarVitrineDoBanco(true);
          })
          .catch(() => undefined);
      }
    });

    return () => {
      cancelado = true;
      subscription.unsubscribe();
    };
  }, [sincronizarVitrineDoBanco]);

  // Assinatura Realtime (Postgres Changes + Broadcast) em estoque_vitrine, alertas_reposicao e produtos
  const perfilAtivoId = perfilAtivo?.id ?? null;

  useEffect(() => {
    if (!supabaseConfigurado || !perfilAtivoId) return;

    const cancelarAssinatura = assinarVitrineTempoReal({
      onEstoqueChange: (payload) => {
        if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
          saldosTempoRealRecentesRef.current.set(
            payload.new.produto_id,
            payload.new.saldo_atual
          );
        } else if (payload.eventType === 'DELETE' && payload.old?.produto_id) {
          saldosTempoRealRecentesRef.current.delete(payload.old.produto_id);
        }
      },
      onProdutoChange: (payload) => {
        const idRemovido =
          payload.eventType === 'DELETE'
            ? payload.old?.id
            : payload.eventType === 'UPDATE' && payload.new.ativo === false
            ? payload.new.id
            : null;
        if (idRemovido) {
          saldosTempoRealRecentesRef.current.delete(idRemovido);
          setAlertaTempoRealDestaqueId((prev) =>
            prev === idRemovido ? null : prev
          );
          setEstado((prev) => ({
            ...prev,
            produtos: removerProdutoDeLista(prev.produtos, idRemovido),
          }));
        }
      },
      onAlertaChange: (payload) => {
        if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
          const novo = payload.new;
          const elevouParaCritico =
            payload.eventType === 'UPDATE' &&
            novo.status === 'aberto' &&
            novo.nivel === 'critico' &&
            payload.old?.nivel !== 'critico';

          if (
            (payload.eventType === 'INSERT' && novo.status === 'aberto') ||
            elevouParaCritico
          ) {
            setAlertaTempoRealDestaqueId(novo.produto_id);
            const chaveAlerta = elevouParaCritico
              ? `${novo.produto_id}-critico`
              : novo.produto_id;
            if (
              !foiAlertaGeradoLocalmente(novo.produto_id) &&
              podeDispararNotificacaoRemota(chaveAlerta)
            ) {
              const prod = estadoRef.current.produtos.find(
                (p) => p.id === novo.produto_id
              );
              if (prod) {
                const saldoRecente =
                  saldosTempoRealRecentesRef.current.get(prod.id) ??
                  prod.quantidadeAtual;
                notificarAlertaProduto(
                  {
                    ...prod,
                    quantidadeAtual: saldoRecente,
                    solicitacaoReposicaoAberta: true,
                    nivelAlertaAberto: novo.nivel,
                  },
                  novo.nivel
                );
              } else {
                dispararAlertaCritico(
                  novo.nivel === 'critico'
                    ? 'Urgente · Reposição na Vitrine'
                    : 'Retirar para Vitrine',
                  'Um produto entrou em alerta de reposição na vitrine.',
                  `vitra-alerta-${novo.produto_id}`
                );
              }
            }
          }
        }
      },
      onBroadcastChange: (payload) => {
        if (payload.acao === 'produto_removido' && payload.produtoId) {
          const idRemovido = payload.produtoId;
          saldosTempoRealRecentesRef.current.delete(idRemovido);
          setAlertaTempoRealDestaqueId((prev) =>
            prev === idRemovido ? null : prev
          );
          setEstado((prev) => ({
            ...prev,
            produtos: removerProdutoDeLista(prev.produtos, idRemovido),
          }));
          return;
        }
        if (payload.acao === 'alerta') {
          const prod = estadoRef.current.produtos.find(
            (p) =>
              (payload.produtoId && p.id === payload.produtoId) ||
              (payload.produtoNome &&
                p.nome.toLowerCase() === payload.produtoNome.toLowerCase())
          );
          const idAlvo = prod?.id ?? payload.produtoId ?? null;
          if (idAlvo) {
            setAlertaTempoRealDestaqueId(idAlvo);
          }
          const chaveDedup =
            idAlvo ?? payload.produtoNome ?? 'alerta-broadcast';
          if (
            !foiAlertaGeradoLocalmente(chaveDedup) &&
            podeDispararNotificacaoRemota(chaveDedup)
          ) {
            if (prod) {
              const saldoRecente =
                saldosTempoRealRecentesRef.current.get(prod.id) ??
                prod.quantidadeAtual;
              notificarAlertaProduto(
                {
                  ...prod,
                  quantidadeAtual: saldoRecente,
                  solicitacaoReposicaoAberta: true,
                },
                prod.nivelAlertaAberto ?? 'atencao'
              );
            } else {
              const nomeProduto = payload.produtoNome ?? 'Produto da vitrine';
              dispararAlertaCritico(
                `Retirar para Vitrine · ${nomeProduto}`,
                `${nomeProduto} precisa de reposição na vitrine.`,
                idAlvo ? `vitra-alerta-${idAlvo}` : undefined
              );
            }
          }
        }
      },
      onSyncNecessario: () => {
        agendarSincronizacaoTempoReal();
      },
    });

    return () => {
      cancelarAssinatura?.();
    };
  }, [
    perfilAtivoId,
    agendarSincronizacaoTempoReal,
    dispararAlertaCritico,
    notificarAlertaProduto,
    foiAlertaGeradoLocalmente,
    podeDispararNotificacaoRemota,
  ]);

  const definirSessaoAutenticada = useCallback(
    async (usuarioDb: UsuarioRow, email?: string) => {
      const perfil = mapearUsuarioDbParaPerfil(usuarioDb, email);
      setPerfilAtivo(perfil);
      setAbaAtiva('vitrine');
      await sincronizarVitrineDoBanco(true);
      notificar('sucesso', `Skina do Pão · Bem-vindo(a), ${perfil.nome}.`);
    },
    [sincronizarVitrineDoBanco, notificar]
  );

  const logout = useCallback(async () => {
    saldosTempoRealRecentesRef.current.clear();
    alertasLocaisRecentesRef.current.clear();
    alertasRemotosRecentesRef.current.clear();
    produtosOcupadosSyncRef.current.clear();
    setToast(null);
    setAlertaTempoRealDestaqueId(null);
    setProdutosEmOperacao({});
    setPerfilAtivo(null);
    setAbaAtiva('vitrine');
    setUltimasConferencias([]);
    setEstado((prev) => ({
      ...prev,
      produtos: [],
      movimentacoes: [],
      inventarios: [],
    }));
    if (supabase) {
      await supabase.auth.signOut().catch(() => undefined);
    }
  }, []);

  const abasPermitidas = useMemo<AbaSistema[]>(() => {
    if (!perfilAtivo) return ['vitrine'];
    return abasParaPapel(perfilAtivo.papel);
  }, [perfilAtivo]);

  const selecionarAba = useCallback(
    (aba: AbaSistema) => {
      if (!perfilAtivo) return;
      if (!abasParaPapel(perfilAtivo.papel).includes(aba)) return;
      setAbaAtiva(aba);
    },
    [perfilAtivo]
  );

  // === Alertas móveis + som ===
  const ativarAlertasCelular = useCallback(async () => {
    const statusAtual = obterStatusNotificacao();
    if (statusAtual === 'unsupported') {
      notificar(
        'alerta',
        'Este navegador não suporta notificações nativas. O alerta visual e sonoro na tela continua ativo.'
      );
      return;
    }
    if (statusAtual === 'denied') {
      setPermissaoNotificacao('denied');
      setModalNotificacaoBloqueadaAberto(true);
      return;
    }
    const resultado = await solicitarPermissaoNotificacao();
    setPermissaoNotificacao(resultado);
    if (resultado === 'granted') {
      notificar(
        'sucesso',
        'Alertas ativados! Você receberá aviso quando a vitrine atingir nível crítico.'
      );
      dispararNotificacaoNativa(
        'Vitra · Skina do Pão',
        'Alertas de vitrine em tempo real ativados.'
      );
    } else if (resultado === 'denied') {
      setModalNotificacaoBloqueadaAberto(true);
    }
  }, [notificar]);

  const fecharModalNotificacaoBloqueada = useCallback(() => {
    setModalNotificacaoBloqueadaAberto(false);
  }, []);

  const alternarSomAlertas = useCallback(() => {
    setEstado((prev) => {
      const novoValor = !prev.somAlertasAtivo;
      if (novoValor) tocarAvisoSonoroDiscreto();
      return { ...prev, somAlertasAtivo: novoValor };
    });
  }, []);

  const verificarConexaoAntesDeGravar = useCallback((): boolean => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setOnline(false);
      setFalhaRedePendente(true);
      notificar('erro', MENSAGEM_SEM_CONEXAO);
      return false;
    }
    if (!online) {
      setFalhaRedePendente(true);
      notificar('erro', MENSAGEM_SEM_CONEXAO);
      return false;
    }
    return true;
  }, [online, notificar]);

  // === Contagem direta na vitrine (confirma no Supabase antes de marcar sincronizado) ===
  const atualizarQuantidadeDireta = useCallback(
    async (
      produtoId: string,
      novaQuantidade: number
    ): Promise<ResultadoOperacaoVitrine> => {
      if (!perfilAtivo) {
        return { ok: false, erro: 'Sessão expirada. Faça login novamente.' };
      }
      if (!verificarConexaoAntesDeGravar()) {
        return { ok: false, erro: MENSAGEM_SEM_CONEXAO };
      }

      const prod = estadoRef.current.produtos.find((p) => p.id === produtoId);
      if (!prod) {
        return { ok: false, erro: 'Produto não encontrado na vitrine.' };
      }

      const qtdLimpa = Math.max(0, Math.round(novaQuantidade));
      const saldoAnterior = prod.quantidadeAtual;

      marcarProdutoOcupado(produtoId, true);
      if (qtdLimpa <= prod.estoqueMinimo) {
        registrarAlertaLocalRecente(prod.id);
      }
      try {
        await registrarContagemDigitadaNoBanco({
          produtoId: prod.id,
          usuarioId: perfilAtivo.id,
          quantidadeDigitada: qtdLimpa,
          saldoAnterior,
          estoqueMinimo: prod.estoqueMinimo,
        });

        void notificarMudancaVitrineBroadcast({
          acao: 'contagem',
          produtoId: prod.id,
          produtoNome: prod.nome,
        });

        setFalhaRedePendente(false);
        const agoraIso = new Date().toISOString();
        const hoje = dataLocalIso();
        const novoStatus = classificarStatusVitrine(
          qtdLimpa,
          prod.estoqueMinimo,
          prod.estoqueIdeal
        );

        const mov: MovimentacaoVitrine = {
          id: `mov-${Date.now()}`,
          tipo: 'ajuste_contagem',
          produtoId: prod.id,
          produtoNome: prod.nome,
          quantidadeUnidades: qtdLimpa - saldoAnterior,
          saldoApos: qtdLimpa,
          motivo: 'Contagem digitada na vitrine',
          responsavel: perfilAtivo.nome,
          dataReferencia: hoje,
          registradoEm: agoraIso,
        };

        setEstado((prev) => ({
          ...prev,
          produtos: aplicarContagemDigitadaEmLista(
            prev.produtos,
            produtoId,
            qtdLimpa,
            agoraIso
          ),
          movimentacoes: [mov, ...prev.movimentacoes].slice(0, 120),
        }));

        saldosTempoRealRecentesRef.current.set(prod.id, qtdLimpa);
        agendarSincronizacaoTempoReal();

        if (novoStatus === 'critico') {
          const nivelCalculado: NivelAlertaDb =
            qtdLimpa === 0 ? 'critico' : 'atencao';
          notificarAlertaProduto(
            {
              ...prod,
              quantidadeAtual: qtdLimpa,
              solicitacaoReposicaoAberta: true,
              nivelAlertaAberto: nivelCalculado,
            },
            nivelCalculado
          );
        } else {
          notificar(
            'sucesso',
            `${prod.nome} atualizado para ${qtdLimpa} ${prod.unidade}.`
          );
        }

        return { ok: true };
      } catch (err) {
        if (ehErroDeRede(err)) {
          setFalhaRedePendente(true);
          notificar('erro', MENSAGEM_SEM_CONEXAO);
          return { ok: false, erro: MENSAGEM_SEM_CONEXAO };
        }
        const msg =
          err instanceof Error
            ? err.message
            : 'Falha ao salvar contagem no Supabase.';
        notificar('erro', msg);
        return { ok: false, erro: msg };
      } finally {
        marcarProdutoOcupado(produtoId, false);
      }
    },
    [
      perfilAtivo,
      verificarConexaoAntesDeGravar,
      marcarProdutoOcupado,
      registrarAlertaLocalRecente,
      agendarSincronizacaoTempoReal,
      notificarAlertaProduto,
      notificar,
    ]
  );

  // === Cadastro Manual de Produto na Vitrine (restrito ao papel 'gestao') ===
  const cadastrarProdutoManual = useCallback(
    async (
      params: NovoProdutoManualParams
    ): Promise<ResultadoOperacaoVitrine> => {
      if (!perfilAtivo) {
        return { ok: false, erro: 'Sessão expirada. Faça login novamente.' };
      }
      if (perfilAtivo.papel !== 'gestao') {
        return {
          ok: false,
          erro: 'Apenas a gestão pode cadastrar novos produtos na vitrine.',
        };
      }
      if (!verificarConexaoAntesDeGravar()) {
        return { ok: false, erro: MENSAGEM_SEM_CONEXAO };
      }

      const nomeLimpo = params.nome.trim();
      if (!nomeLimpo) {
        return { ok: false, erro: 'Informe o nome do produto.' };
      }
      if (params.codigoPdv.trim() === '99') {
        return {
          ok: false,
          erro: 'Código 99 (Produto Diverso) não é permitido. Use um código específico.',
        };
      }

      const validacaoEstoque = validarParametrosEstoqueProduto(
        params.estoqueMinimo,
        params.estoqueIdeal
      );
      if (!validacaoEstoque.valido) {
        return { ok: false, erro: validacaoEstoque.erro };
      }

      const origemFinal: OrigemProdutoDb =
        params.categoria === 'salgados'
          ? 'terceirizado'
          : params.origemProduto || obterOrigemPadraoPorSetor(params.categoria);

      const configBandeja = normalizarConfiguracaoBandejaProduto({
        setor: params.categoria,
        origem: origemFinal,
        unidade: mapearUnidadeUiParaDb(params.unidade),
        capacidadeBandeja: params.capacidadeBandeja,
      });
      if (!configBandeja.valido) {
        return {
          ok: false,
          erro: configBandeja.erro ?? MENSAGEM_CAPACIDADE_BANDEJA_INVALIDA,
        };
      }

      try {
        const criado = await cadastrarProdutoVitrineNoBanco({
          usuarioId: perfilAtivo.id,
          papelUsuario: perfilAtivo.papel,
          codigoReferencia: params.codigoPdv,
          nome: nomeLimpo,
          categoria: mapearCategoriaUiParaDb(params.categoria),
          origem: origemFinal,
          unidadeControle: configBandeja.unidadeControleDb,
          capacidadeBandeja: configBandeja.capacidadeBandeja,
          saldoAtual: params.saldoInicial,
          estoqueMinimo: params.estoqueMinimo,
          estoqueIdeal: params.estoqueIdeal,
        });

        if (criado.alertaAberto) {
          registrarAlertaLocalRecente(criado.produto.id);
        }

        void notificarMudancaVitrineBroadcast({
          acao: 'produto',
          produtoId: criado.produto.id,
          produtoNome: nomeLimpo,
        });

        setFalhaRedePendente(false);
        const novoProdutoUi = mapearCombinadoBancoParaProdutoUi(criado);

        setEstado((prev) => ({
          ...prev,
          produtos: [
            novoProdutoUi,
            ...prev.produtos.filter((p) => p.id !== novoProdutoUi.id),
          ],
        }));

        saldosTempoRealRecentesRef.current.set(
          novoProdutoUi.id,
          novoProdutoUi.quantidadeAtual
        );
        agendarSincronizacaoTempoReal();

        if (novoProdutoUi.quantidadeAtual <= novoProdutoUi.estoqueMinimo) {
          const nivelInicial: NivelAlertaDb =
            novoProdutoUi.quantidadeAtual === 0 ? 'critico' : 'atencao';
          notificarAlertaProduto(
            novoProdutoUi,
            novoProdutoUi.nivelAlertaAberto ?? nivelInicial
          );
        } else {
          notificar(
            'sucesso',
            `Produto "${nomeLimpo}" cadastrado na vitrine com ${novoProdutoUi.quantidadeAtual} ${novoProdutoUi.unidade}.`
          );
        }

        return { ok: true };
      } catch (err) {
        if (ehErroDeRede(err)) {
          setFalhaRedePendente(true);
          notificar('erro', MENSAGEM_SEM_CONEXAO);
          return { ok: false, erro: MENSAGEM_SEM_CONEXAO };
        }
        const msg =
          err instanceof Error
            ? err.message
            : 'Erro ao cadastrar produto na vitrine.';
        return { ok: false, erro: msg };
      }
    },
    [
      perfilAtivo,
      verificarConexaoAntesDeGravar,
      registrarAlertaLocalRecente,
      agendarSincronizacaoTempoReal,
      notificarAlertaProduto,
      notificar,
    ]
  );

  // === Edição de Produto na Vitrine (restrito ao papel 'gestao') ===
  const editarProdutoManual = useCallback(
    async (
      produtoId: string,
      params: NovoProdutoManualParams
    ): Promise<ResultadoOperacaoVitrine> => {
      if (!perfilAtivo) {
        return { ok: false, erro: 'Sessão expirada. Faça login novamente.' };
      }
      if (perfilAtivo.papel !== 'gestao') {
        return {
          ok: false,
          erro: 'Apenas a gestão pode editar produtos na vitrine.',
        };
      }
      if (!verificarConexaoAntesDeGravar()) {
        return { ok: false, erro: MENSAGEM_SEM_CONEXAO };
      }

      const nomeLimpo = params.nome.trim();
      if (!nomeLimpo) {
        return { ok: false, erro: 'Informe o nome do produto.' };
      }
      if (params.codigoPdv.trim() === '99') {
        return {
          ok: false,
          erro: 'Código 99 (Produto Diverso) não é permitido. Use um código específico.',
        };
      }

      const validacaoEstoque = validarParametrosEstoqueProduto(
        params.estoqueMinimo,
        params.estoqueIdeal
      );
      if (!validacaoEstoque.valido) {
        return { ok: false, erro: validacaoEstoque.erro };
      }

      const origemFinal: OrigemProdutoDb =
        params.categoria === 'salgados'
          ? 'terceirizado'
          : params.origemProduto || obterOrigemPadraoPorSetor(params.categoria);

      const configBandeja = normalizarConfiguracaoBandejaProduto({
        setor: params.categoria,
        origem: origemFinal,
        unidade: mapearUnidadeUiParaDb(params.unidade),
        capacidadeBandeja: params.capacidadeBandeja,
      });
      if (!configBandeja.valido) {
        return {
          ok: false,
          erro: configBandeja.erro ?? MENSAGEM_CAPACIDADE_BANDEJA_INVALIDA,
        };
      }

      marcarProdutoOcupado(produtoId, true);
      try {
        const atualizado = await atualizarProdutoVitrineNoBanco({
          produtoId,
          usuarioId: perfilAtivo.id,
          papelUsuario: perfilAtivo.papel,
          codigoReferencia: params.codigoPdv,
          nome: nomeLimpo,
          categoria: mapearCategoriaUiParaDb(params.categoria),
          origem: origemFinal,
          unidadeControle: configBandeja.unidadeControleDb,
          capacidadeBandeja: configBandeja.capacidadeBandeja,
          saldoAtual: params.saldoInicial,
          estoqueMinimo: params.estoqueMinimo,
          estoqueIdeal: params.estoqueIdeal,
        });

        void notificarMudancaVitrineBroadcast({
          acao: 'produto',
          produtoId,
          produtoNome: nomeLimpo,
        });

        setFalhaRedePendente(false);
        const produtoAtualizadoUi = mapearCombinadoBancoParaProdutoUi(atualizado);

        setEstado((prev) => ({
          ...prev,
          produtos: prev.produtos.map((p) =>
            p.id === produtoId ? produtoAtualizadoUi : p
          ),
        }));

        saldosTempoRealRecentesRef.current.set(
          produtoAtualizadoUi.id,
          produtoAtualizadoUi.quantidadeAtual
        );
        agendarSincronizacaoTempoReal();

        notificar('sucesso', `"${nomeLimpo}" atualizado na vitrine.`);
        return { ok: true };
      } catch (err) {
        if (ehErroDeRede(err)) {
          setFalhaRedePendente(true);
          notificar('erro', MENSAGEM_SEM_CONEXAO);
          return { ok: false, erro: MENSAGEM_SEM_CONEXAO };
        }
        const msg =
          err instanceof Error
            ? err.message
            : 'Erro ao atualizar produto na vitrine.';
        return { ok: false, erro: msg };
      } finally {
        marcarProdutoOcupado(produtoId, false);
      }
    },
    [
      perfilAtivo,
      verificarConexaoAntesDeGravar,
      marcarProdutoOcupado,
      agendarSincronizacaoTempoReal,
      notificar,
    ]
  );

  // === Remoção de Produto da Vitrine (restrito ao papel 'gestao') ===
  const removerProdutoVitrine = useCallback(
    async (produtoId: string): Promise<ResultadoOperacaoVitrine> => {
      if (!perfilAtivo) {
        return { ok: false, erro: 'Sessão expirada. Faça login novamente.' };
      }
      if (perfilAtivo.papel !== 'gestao') {
        return {
          ok: false,
          erro: 'Apenas a gestão pode remover produtos da vitrine.',
        };
      }
      if (!verificarConexaoAntesDeGravar()) {
        return { ok: false, erro: MENSAGEM_SEM_CONEXAO };
      }

      const prod = estadoRef.current.produtos.find((p) => p.id === produtoId);
      if (!prod) {
        return { ok: false, erro: 'Produto não encontrado na vitrine.' };
      }

      marcarProdutoOcupado(produtoId, true);
      try {
        await removerProdutoVitrineNoBanco({
          produtoId,
          usuarioId: perfilAtivo.id,
          papelUsuario: perfilAtivo.papel,
        });

        void notificarMudancaVitrineBroadcast({
          acao: 'produto_removido',
          produtoId,
          produtoNome: prod.nome,
        });

        setFalhaRedePendente(false);
        saldosTempoRealRecentesRef.current.delete(produtoId);
        setAlertaTempoRealDestaqueId((prev) =>
          prev === produtoId ? null : prev
        );
        setEstado((prev) => ({
          ...prev,
          produtos: removerProdutoDeLista(prev.produtos, produtoId),
        }));

        agendarSincronizacaoTempoReal();
        notificar('sucesso', `"${prod.nome}" removido da vitrine.`);
        return { ok: true };
      } catch (err) {
        if (ehErroDeRede(err)) {
          setFalhaRedePendente(true);
          notificar('erro', MENSAGEM_SEM_CONEXAO);
          return { ok: false, erro: MENSAGEM_SEM_CONEXAO };
        }
        const msg =
          err instanceof Error
            ? err.message
            : 'Erro ao remover produto da vitrine.';
        notificar('erro', msg);
        return { ok: false, erro: msg };
      } finally {
        marcarProdutoOcupado(produtoId, false);
      }
    },
    [
      perfilAtivo,
      verificarConexaoAntesDeGravar,
      marcarProdutoOcupado,
      agendarSincronizacaoTempoReal,
      notificar,
    ]
  );

  // === Reposição rápida (confirma no Supabase antes de alterar o saldo) ===
  const reporProduto = useCallback(
    async (
      produtoId: string,
      quantidade?: number,
      origem: 'vitrine' | 'alerta' = 'vitrine'
    ): Promise<ResultadoOperacaoVitrine> => {
      if (!perfilAtivo) {
        return { ok: false, erro: 'Sessão expirada. Faça login novamente.' };
      }
      if (!verificarConexaoAntesDeGravar()) {
        return { ok: false, erro: MENSAGEM_SEM_CONEXAO };
      }

      if (produtosOcupadosSyncRef.current.has(produtoId)) {
        return { ok: false, erro: 'Reposição já em andamento para este item.' };
      }

      const prod = estadoRef.current.produtos.find((p) => p.id === produtoId);
      if (!prod) {
        return { ok: false, erro: 'Produto não encontrado na vitrine.' };
      }

      if (
        origem === 'vitrine' &&
        (quantidade === undefined ||
          !Number.isFinite(quantidade) ||
          Math.round(quantidade) < 1)
      ) {
        const msgQtd =
          'Informe uma quantidade de reposição válida (maior ou igual a 1).';
        notificar('erro', msgQtd);
        return { ok: false, erro: msgQtd };
      }

      const qtd = Math.max(
        1,
        Math.round(quantidade ?? calcularQuantidadeSugeridaReposicao(prod))
      );
      const saldoAnterior = prod.quantidadeAtual;

      marcarProdutoOcupado(produtoId, true);
      try {
        const { novoSaldo } = await registrarReposicaoNoBanco({
          produtoId: prod.id,
          usuarioId: perfilAtivo.id,
          quantidadeReposta: qtd,
          saldoAtual: saldoAnterior,
          estoqueMinimo: prod.estoqueMinimo,
        });

        void notificarMudancaVitrineBroadcast({
          acao: 'reposicao',
          produtoId: prod.id,
          produtoNome: prod.nome,
        });

        setFalhaRedePendente(false);
        const agoraIso = new Date().toISOString();
        const hoje = dataLocalIso();

        const mov: MovimentacaoVitrine = {
          id: `rep-${Date.now()}`,
          tipo: 'reposicao',
          produtoId: prod.id,
          produtoNome: prod.nome,
          quantidadeUnidades: qtd,
          saldoApos: novoSaldo,
          motivo:
            origem === 'alerta'
              ? 'Reposição confirmada via Alerta de Vitrine'
              : 'Reposição registrada na Vitrine',
          responsavel: perfilAtivo.nome,
          dataReferencia: hoje,
          registradoEm: agoraIso,
        };

        saldosTempoRealRecentesRef.current.set(prod.id, novoSaldo);

        setEstado((prev) => ({
          ...prev,
          produtos: aplicarReposicaoEmLista(
            prev.produtos,
            produtoId,
            qtd,
            agoraIso,
            novoSaldo
          ),
          movimentacoes: [mov, ...prev.movimentacoes].slice(0, 120),
        }));

        if (
          novoSaldo > prod.estoqueMinimo &&
          alertaTempoRealDestaqueId === prod.id
        ) {
          setAlertaTempoRealDestaqueId(null);
        }

        agendarSincronizacaoTempoReal();

        notificar(
          'sucesso',
          `${prod.nome} reposto (+${qtd} ${prod.unidade}). Saldo atual: ${novoSaldo} ${prod.unidade}.`
        );

        return { ok: true };
      } catch (err) {
        if (ehErroDeRede(err)) {
          setFalhaRedePendente(true);
          notificar('erro', MENSAGEM_SEM_CONEXAO);
          return { ok: false, erro: MENSAGEM_SEM_CONEXAO };
        }
        const msg =
          err instanceof Error
            ? err.message
            : 'Falha ao gravar reposição no Supabase.';
        notificar('erro', msg);
        return { ok: false, erro: msg };
      } finally {
        marcarProdutoOcupado(produtoId, false);
      }
    },
    [
      perfilAtivo,
      alertaTempoRealDestaqueId,
      verificarConexaoAntesDeGravar,
      marcarProdutoOcupado,
      agendarSincronizacaoTempoReal,
      notificar,
    ]
  );

  // === Sinalização manual de reposição pelo balcão (persistida em alertas_reposicao) ===
  const solicitarReposicao = useCallback(
    async (
      produtoId: string,
      nivel: NivelAlertaDb = 'atencao'
    ): Promise<ResultadoOperacaoVitrine> => {
      if (!perfilAtivo) {
        return { ok: false, erro: 'Sessão expirada. Faça login novamente.' };
      }
      if (!verificarConexaoAntesDeGravar()) {
        return { ok: false, erro: MENSAGEM_SEM_CONEXAO };
      }

      const prod = estadoRef.current.produtos.find((p) => p.id === produtoId);
      if (!prod) {
        return { ok: false, erro: 'Produto não encontrado na vitrine.' };
      }

      marcarProdutoOcupado(produtoId, true);
      registrarAlertaLocalRecente(prod.id);
      try {
        const { alerta, jaExistia, nivelElevado } =
          await solicitarReposicaoNoBanco({
            produtoId: prod.id,
            usuarioId: perfilAtivo.id,
            nivel,
          });

        setFalhaRedePendente(false);
        const agoraIso = new Date().toISOString();
        setEstado((prev) => ({
          ...prev,
          produtos: prev.produtos.map((p) =>
            p.id === produtoId
              ? {
                  ...p,
                  solicitacaoReposicaoAberta: alerta.status === 'aberto',
                  nivelAlertaAberto: alerta.nivel,
                  atualizadoEm: agoraIso,
                }
              : p
          ),
        }));

        if (jaExistia) {
          notificar(
            'alerta',
            alerta.nivel === 'critico'
              ? `${prod.nome} já está na fila Pedir para Repor.`
              : `${prod.nome} já está sinalizado na fila de reposição.`
          );
          agendarSincronizacaoTempoReal();
          return { ok: true };
        }

        void notificarMudancaVitrineBroadcast({
          acao: 'alerta',
          produtoId: prod.id,
          produtoNome: prod.nome,
          abertoPor: perfilAtivo.id,
        });

        setAlertaTempoRealDestaqueId(prod.id);

        const nivelFinal: NivelAlertaDb =
          nivel === 'critico' || nivelElevado ? 'critico' : alerta.nivel;

        notificarAlertaProduto(
          {
            ...prod,
            solicitacaoReposicaoAberta: true,
            nivelAlertaAberto: nivelFinal,
          },
          nivelFinal
        );

        agendarSincronizacaoTempoReal();
        return { ok: true };
      } catch (err) {
        alertasLocaisRecentesRef.current.delete(prod.id);
        if (ehErroDeRede(err)) {
          setFalhaRedePendente(true);
          notificar('erro', MENSAGEM_SEM_CONEXAO);
          return { ok: false, erro: MENSAGEM_SEM_CONEXAO };
        }
        const msg =
          err instanceof Error
            ? err.message
            : 'Falha ao sinalizar alerta no Supabase.';
        notificar('erro', msg);
        return { ok: false, erro: msg };
      } finally {
        marcarProdutoOcupado(produtoId, false);
      }
    },
    [
      perfilAtivo,
      verificarConexaoAntesDeGravar,
      marcarProdutoOcupado,
      registrarAlertaLocalRecente,
      agendarSincronizacaoTempoReal,
      notificarAlertaProduto,
      notificar,
    ]
  );

  // === Contagem Digitada em Lote (Prancheta Rápida) ===
  const salvarContagemVitrine = useCallback(
    async (params: {
      dataReferencia: string;
      turno: 'abertura' | 'troca_turno' | 'fechamento';
      contagensPorProduto: Record<string, number>;
    }): Promise<ResultadoOperacaoVitrine<RegistroInventarioDiario>> => {
      if (!perfilAtivo) {
        return { ok: false, erro: 'Sessão expirada. Faça login novamente.' };
      }
      if (!verificarConexaoAntesDeGravar()) {
        return { ok: false, erro: MENSAGEM_SEM_CONEXAO };
      }

      const atual = estadoRef.current;
      if (dataEhFutura(params.dataReferencia)) {
        const msgFutura =
          'A data da contagem não pode ser posterior a hoje. Escolha hoje ou uma data anterior.';
        notificar('erro', msgFutura);
        return { ok: false, erro: msgFutura };
      }
      const dataContagemIso = normalizarDataReferenciaIso(
        params.dataReferencia
      );
      const criadoEmContagemIso = comporTimestampDataContagemLocal(
        dataContagemIso,
        new Date()
      );
      const itensReconciliados = atual.produtos.map((p) => {
        const fisico =
          params.contagensPorProduto[p.id] !== undefined
            ? Math.max(0, Math.round(params.contagensPorProduto[p.id]))
            : p.quantidadeAtual;
        return reconciliarItemInventario(p, fisico);
      });

      setSalvandoContagemLote(true);
      for (const rec of itensReconciliados) {
        const prod = atual.produtos.find((p) => p.id === rec.produtoId);
        if (prod && rec.contagemFisica <= prod.estoqueMinimo) {
          registrarAlertaLocalRecente(prod.id);
        }
      }
      try {
        const resultadosLote = await Promise.all(
          itensReconciliados.map((rec) => {
            const prod = atual.produtos.find((p) => p.id === rec.produtoId);
            if (!prod) return Promise.resolve(null);
            return registrarContagemDigitadaNoBanco({
              produtoId: prod.id,
              usuarioId: perfilAtivo.id,
              quantidadeDigitada: rec.contagemFisica,
              saldoAnterior: prod.quantidadeAtual,
              estoqueMinimo: prod.estoqueMinimo,
              dataReferencia: dataContagemIso,
              criadoEm: criadoEmContagemIso,
            });
          })
        );

        void notificarMudancaVitrineBroadcast({
          acao: 'contagem',
        });

        setFalhaRedePendente(false);
        const criadoEmBanco =
          resultadosLote.find((r) => r?.conferencia?.criado_em)?.conferencia
            .criado_em ?? criadoEmContagemIso;

        const registro: RegistroInventarioDiario = {
          id: `cnt-${Date.now()}`,
          dataReferencia: dataContagemIso,
          turno: params.turno,
          responsavel: perfilAtivo.nome,
          itens: itensReconciliados,
          totalDivergenciaNegativa: 0,
          registradoEm: criadoEmBanco,
        };

        const primeiroIdConferencia =
          resultadosLote.find((r) => r?.conferencia?.id)?.conferencia.id ??
          registro.id;
        const itensConferenciaOrdenados = [...itensReconciliados]
          .map((rec) => ({
            produtoId: rec.produtoId,
            produtoNome: rec.produtoNome,
            unidade: rec.unidade,
            quantidadeDigitada: rec.contagemFisica,
          }))
          .sort((a, b) => a.produtoNome.localeCompare(b.produtoNome, 'pt-BR'));

        const conferenciaImediata: HistoricoConferenciaVitrine = {
          id: primeiroIdConferencia,
          usuarioId: perfilAtivo.id,
          criadoEm: criadoEmBanco,
          dataReferencia: dataContagemIso,
          responsavelNome: perfilAtivo.nome,
          responsavelPapel: perfilAtivo.papel,
          totalItens: itensConferenciaOrdenados.length,
          itens: itensConferenciaOrdenados,
          resumoItens: itensConferenciaOrdenados
            .map((item) => `${item.produtoNome}: ${item.quantidadeDigitada}`)
            .join(' · '),
        };

        setUltimasConferencias((prev) => {
          const idsNovos = new Set(
            resultadosLote
              .map((r) => r?.conferencia?.id)
              .filter((id): id is string => Boolean(id))
          );
          const semDuplicados = prev.filter((c) => !idsNovos.has(c.id));
          return [conferenciaImediata, ...semDuplicados].sort(
            (a, b) =>
              new Date(b.criadoEm).getTime() - new Date(a.criadoEm).getTime()
          );
        });

        for (const rec of itensReconciliados) {
          saldosTempoRealRecentesRef.current.set(
            rec.produtoId,
            rec.contagemFisica
          );
        }

        const agoraAtualizacaoIso = new Date().toISOString();

        setEstado((prev) => ({
          ...prev,
          produtos: prev.produtos.map((p) => {
            const rec = itensReconciliados.find((i) => i.produtoId === p.id);
            if (!rec) return p;
            const emAlerta = rec.contagemFisica <= p.estoqueMinimo;
            return {
              ...p,
              quantidadeAtual: rec.contagemFisica,
              solicitacaoReposicaoAberta: emAlerta,
              nivelAlertaAberto: emAlerta
                ? rec.contagemFisica === 0
                  ? 'critico'
                  : 'atencao'
                : null,
              atualizadoEm: agoraAtualizacaoIso,
            };
          }),
          inventarios: [registro, ...prev.inventarios].slice(0, 30),
        }));

        agendarSincronizacaoTempoReal();

        const rotuloDataSalva =
          dataContagemIso === dataLocalIso()
            ? `Hoje, ${formatarDataBr(dataContagemIso)}`
            : formatarDataBr(dataContagemIso);

        notificar(
          'sucesso',
          `Contagem sincronizada (${rotuloDataSalva} · ${
            itensReconciliados.length
          } ${
            itensReconciliados.length === 1 ? 'item salvo' : 'itens salvos'
          }).`
        );

        return { ok: true, dados: registro };
      } catch (err) {
        if (ehErroDeRede(err)) {
          setFalhaRedePendente(true);
          notificar('erro', MENSAGEM_SEM_CONEXAO);
          return { ok: false, erro: MENSAGEM_SEM_CONEXAO };
        }
        const msg =
          err instanceof Error
            ? err.message
            : 'Erro ao sincronizar conferência em lote com o Supabase.';
        notificar('erro', msg);
        void sincronizarVitrineDoBanco(false);
        return { ok: false, erro: msg };
      } finally {
        setSalvandoContagemLote(false);
      }
    },
    [
      perfilAtivo,
      verificarConexaoAntesDeGravar,
      registrarAlertaLocalRecente,
      agendarSincronizacaoTempoReal,
      notificar,
      sincronizarVitrineDoBanco,
    ]
  );

  const itensVitrine = useMemo(
    () => montarVisaoVitrine(estado.produtos),
    [estado.produtos]
  );

  const resumoVitrine = useMemo<ResumoVitrineContagem>(() => {
    let criticos = 0;
    let atencao = 0;
    let abastecidos = 0;
    for (const item of itensVitrine) {
      if (item.status === 'critico') criticos += 1;
      else if (item.status === 'atencao') atencao += 1;
      else abastecidos += 1;
    }
    return { criticos, atencao, abastecidos, total: itensVitrine.length };
  }, [itensVitrine]);

  const alertasReposicao = useMemo(
    () => obterAlertasReposicao(estado.produtos),
    [estado.produtos]
  );

  const filaRetirarVitrine = useMemo(
    () =>
      alertasReposicao.filter((i) => i.tipoAcaoReposicao === 'retirar_vitrine'),
    [alertasReposicao]
  );

  const filaPedirCompra = useMemo(
    () =>
      alertasReposicao.filter((i) => i.tipoAcaoReposicao === 'pedir_compra'),
    [alertasReposicao]
  );

  const copiarListaReposicaoWhatsApp = useCallback(async (): Promise<boolean> => {
    const texto = gerarTextoListaWhatsApp(filaPedirCompra, new Date());

    const copiarViaTextareaFallback = (conteudo: string): boolean => {
      if (typeof document === 'undefined') return false;
      const textarea = document.createElement('textarea');
      textarea.value = conteudo;
      textarea.setAttribute('readonly', 'true');
      textarea.style.position = 'fixed';
      textarea.style.top = '-9999px';
      textarea.style.left = '-9999px';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      let copiado = false;
      try {
        copiado = document.execCommand('copy');
      } catch {
        copiado = false;
      } finally {
        document.body.removeChild(textarea);
      }
      return copiado;
    };

    let sucesso = false;
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === 'function'
    ) {
      try {
        await navigator.clipboard.writeText(texto);
        sucesso = true;
      } catch {
        sucesso = copiarViaTextareaFallback(texto);
      }
    } else {
      sucesso = copiarViaTextareaFallback(texto);
    }

    if (sucesso) {
      notificar(
        'sucesso',
        'Lista de reposição copiada para colar no WhatsApp.'
      );
      return true;
    }

    notificar(
      'erro',
      'Não foi possível copiar automaticamente. Permita o acesso à área de transferência.'
    );
    return false;
  }, [filaPedirCompra, notificar]);

  const semConexaoSincronizacao = !online || falhaRedePendente;

  const value = useMemo<BakeryContextValue>(
    () => ({
      estado,
      online,
      semConexaoSincronizacao,
      carregandoSessao,
      carregandoVitrine,
      produtosEmOperacao,
      salvandoContagemLote,
      perfilAtivo,
      abaAtiva,
      abasPermitidas,
      itensVitrine,
      resumoVitrine,
      alertasReposicao,
      filaRetirarVitrine,
      filaPedirCompra,
      ultimasConferencias,
      alertaTempoRealDestaqueId,
      toast,
      permissaoNotificacao,
      modalNotificacaoBloqueadaAberto,
      definirSessaoAutenticada,
      logout,
      selecionarAba,
      ativarAlertasCelular,
      fecharModalNotificacaoBloqueada,
      alternarSomAlertas,
      limparToast,
      notificar,
      cadastrarProdutoManual,
      editarProdutoManual,
      removerProdutoVitrine,
      atualizarQuantidadeDireta,
      reporProduto,
      solicitarReposicao,
      copiarListaReposicaoWhatsApp,
      salvarContagemVitrine,
    }),
    [
      estado,
      online,
      semConexaoSincronizacao,
      carregandoSessao,
      carregandoVitrine,
      produtosEmOperacao,
      salvandoContagemLote,
      perfilAtivo,
      abaAtiva,
      abasPermitidas,
      itensVitrine,
      resumoVitrine,
      alertasReposicao,
      filaRetirarVitrine,
      filaPedirCompra,
      ultimasConferencias,
      alertaTempoRealDestaqueId,
      toast,
      permissaoNotificacao,
      modalNotificacaoBloqueadaAberto,
      definirSessaoAutenticada,
      logout,
      selecionarAba,
      ativarAlertasCelular,
      fecharModalNotificacaoBloqueada,
      alternarSomAlertas,
      limparToast,
      notificar,
      cadastrarProdutoManual,
      editarProdutoManual,
      removerProdutoVitrine,
      atualizarQuantidadeDireta,
      reporProduto,
      solicitarReposicao,
      copiarListaReposicaoWhatsApp,
      salvarContagemVitrine,
    ]
  );

  return (
    <BakeryContext.Provider value={value}>{children}</BakeryContext.Provider>
  );
}

export function useBakery(): BakeryContextValue {
  const ctx = useContext(BakeryContext);
  if (!ctx) {
    throw new Error('useBakery deve ser usado dentro de <BakeryProvider>');
  }
  return ctx;
}
