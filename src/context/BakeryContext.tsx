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
  BasePesoReferenciaPaes,
  CategoriaProdutoVitrine,
  EstadoVitra,
  IconeProduto,
  ItemVitrineView,
  MovimentacaoVitrine,
  PapelUsuario,
  PerfilUsuario,
  ProdutoSkina,
  RegistroInventarioDiario,
  SugestaoReposicaoPosBalanco,
  TurnoConferencia,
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
  registrarContagemLoteNoBanco,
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
  aplicarContagemLoteEmProdutos,
  aplicarMarcadorAjusteAvulsoEmTimestamp,
  aplicarMarcadorTurnoEmTimestamp,
  aplicarReposicaoEmLista,
  avaliarDisparoLembreteContagem,
  calcularQuantidadeSugeridaReposicao,
  classificarStatusVitrine,
  decodificarCodigoPdvParaExibicao,
  descreverConfirmacaoSolicitacaoReposicao,
  deveSincronizarSaldoAoVivoNaContagem,
  diagnosticarErroSupabase,
  executarEmLotesConcorrentes,
  extrairComandoDeepLinkDeMensagemSw,
  extrairComandoDeepLinkDeSearchParams,
  gerarChaveDeduplicacaoLembreteContagem,
  gerarTextoListaWhatsApp,
  gerarUrlEnviarWhatsApp,
  identificarSugestoesReposicaoPosBalanco,
  LIMITE_MAXIMO_QUANTIDADE_VITRINE,
  mapearCategoriaDbParaUi,
  mapearCategoriaUiParaDb,
  MENSAGEM_CAPACIDADE_BANDEJA_INVALIDA,
  MENSAGEM_LIMITE_MAXIMO_CONTAGEM,
  MENSAGEM_LIMITE_MAXIMO_REPOSICAO,
  MENSAGEM_PESO_REFERENCIA_INVALIDO,
  montarPayloadNotificacaoLembreteContagem,
  montarPayloadNotificacaoRicaAlerta,
  montarTextoNotificacaoAlerta,
  montarVisaoVitrine,
  limitarTamanhoFonteGestao,
  normalizarConfiguracaoBandejaProduto,
  normalizarPesoReferenciaPaes,
  normalizarTurnoConferencia,
  obterAlertasReposicao,
  obterEstadoAcessibilidadeVisual,
  obterOrigemPadraoPorSetor,
  obterSaldoAnteriorHistoricoProduto,
  PADRAO_LOJA_PESO_UNIDADE_PAES_KG,
  PREFIXO_STORAGE_LEMBRETE_CONTAGEM,
  permiteBandejaProducaoPaes,
  reconciliarItemInventario,
  removerProdutoDeLista,
  ROTULO_TURNO_CONFERENCIA,
  TAMANHO_FONTE_BALCAO_PADRAO,
  TAMANHO_FONTE_GESTAO_PADRAO,
  validarParametrosEstoqueProduto,
  validarQuantidadeContagemVitrine,
  validarQuantidadeReposicaoVitrine,
  vincularTurnosConhecidosConferencias,
  type ComandoDeepLinkNotificacao,
  type EstadoAcessibilidadeVisualGestao,
  type ReferenciaTurnoConferencia,
} from '../domain/vitraEngine.ts';
import {
  comporTimestampDataContagemLocal,
  dataEhFutura,
  dataLocalIso,
  formatarDataBr,
  formatarHoraBr,
  normalizarDataReferenciaIso,
} from '../utils/dataLocal.ts';
import {
  diagnosticarSuporteNotificacaoMobile,
  dispararNotificacaoNativa,
  dispararPayloadNotificacaoVitra,
  obterStatusNotificacao,
  solicitarPermissaoNotificacao,
  tentarRegistrarPeriodicSyncContagem,
  tocarAvisoSonoroDiscreto,
} from '../utils/alertsAudio.ts';
import type {
  DiagnosticoSuporteNotificacaoMobile,
  StatusPermissaoNotificacao,
} from '../utils/alertsAudio.ts';

const STORAGE_AUDIO_KEY = 'vitra_skina_som_alertas_v5';
const STORAGE_TURNOS_CONFERENCIAS_KEY = 'vitra_skina_turnos_conferencias_v1';
const STORAGE_COLD_START_CACHE_KEY = 'vitra_skina_cold_start_v1';
const STORAGE_PESOS_PAES_KEY = 'vitra_skina_pesos_paes_v1';
const STORAGE_TAMANHO_FONTE_GESTAO_KEY = 'vitra_skina_tamanho_fonte_gestao_v1';
const STORAGE_TAMANHO_FONTE_BALCAO_KEY = 'vitra_skina_tamanho_fonte_balcao_v1';
const STORAGE_CONTRASTE_GESTAO_KEY = 'vitra_skina_contraste_gestao_v1';
const STORAGE_CONTRASTE_BALCAO_KEY = 'vitra_skina_contraste_balcao_v1';
const LIMITE_CONCORRENCIA_CONTAGEM_LOTE = 5;
const TTL_PODAR_ALERTA_MS = 12_000;
const LIMITE_CHAVES_MAPA_ALERTAS = 100;
export const MENSAGEM_SEM_CONEXAO =
  'Sem conexão com a internet — as alterações não foram sincronizadas';

export type AbaSistema = 'vitrine' | 'estoque' | 'contagem';

export interface ToastMensagem {
  id: string;
  tipo: 'sucesso' | 'alerta' | 'erro';
  texto: string;
  produtoId?: string;
  ehAlertaReposicao?: boolean;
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
  pesoReferenciaKg?: number | null;
  basePesoReferencia?: BasePesoReferenciaPaes | null;
  origemProduto: OrigemProdutoDb;
}

export interface ResultadoOperacaoVitrine<T = undefined> {
  ok: boolean;
  erro?: string;
  dados?: T;
}

export interface FocoDeepLinkItemAlerta {
  produtoId: string;
  alertaId?: string | null;
  nonce: number;
}

export interface FocoDeepLinkTurnoBalanco {
  turno: TurnoConferencia;
  nonce: number;
}

export interface RascunhoContagemVitra {
  contagens: Record<string, { valor: string; saldoBase: number }>;
  descricao: string;
  dataReferencia: string;
  turno: TurnoConferencia;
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
  filaPedirCompra: ItemVitrineView[];
  ultimasConferencias: HistoricoConferenciaVitrine[];
  alertaTempoRealDestaqueId: string | null;
  focoDeepLinkItemAlerta: FocoDeepLinkItemAlerta | null;
  focoDeepLinkTurnoBalanco: FocoDeepLinkTurnoBalanco | null;
  rascunhoContagem: RascunhoContagemVitra;
  atualizarRascunhoContagem: (
    atualizacao:
      | Partial<RascunhoContagemVitra>
      | ((atual: RascunhoContagemVitra) => RascunhoContagemVitra)
  ) => void;
  limparRascunhoContagem: () => void;
  sugestaoReposicaoPosBalanco: SugestaoReposicaoPosBalanco | null;
  toast: ToastMensagem | null;
  permissaoNotificacao: StatusPermissaoNotificacao;
  diagnosticoNotificacaoMobile: DiagnosticoSuporteNotificacaoMobile;
  modalNotificacaoBloqueadaAberto: boolean;
  acessibilidadeVisual: EstadoAcessibilidadeVisualGestao;
  ajustarTamanhoFonteGestao: (variacao: 1 | -1) => void;
  alternarContrasteAcessibilidade: () => void;
  limparSugestaoReposicaoPosBalanco: () => void;
  consumirFocoDeepLinkItemAlerta: () => void;
  consumirFocoDeepLinkTurnoBalanco: () => void;
  focarItemPorDeepLink: (produtoId: string, alertaId?: string | null) => void;

  // Sessão real Supabase Auth
  autenticarComCredenciais: (
    email: string,
    senha: string
  ) => Promise<ResultadoOperacaoVitrine>;
  definirSessaoAutenticada: (
    usuarioDb: UsuarioRow,
    email?: string
  ) => Promise<void>;
  logout: () => Promise<void>;
  selecionarAba: (aba: AbaSistema) => void;

  // Alertas móveis + som + lembretes programados (09:00 e 15:00)
  ativarAlertasCelular: () => Promise<void>;
  enviarNotificacaoTesteItemFalta: () => Promise<void>;
  enviarNotificacaoTesteLembreteContagem: (
    turno?: TurnoConferencia
  ) => Promise<void>;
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
  enviarListaReposicaoWhatsApp: () => Promise<boolean>;

  // Contagem Digitada / Balanço em Lote (com suporte a seleção de setores, descrição e turnos Manhã/Tarde)
  salvarContagemVitrine: (params: {
    dataReferencia: string;
    turno: TurnoConferencia;
    contagensPorProduto: Record<string, number>;
    descricao?: string;
    setoresSelecionados?: CategoriaProdutoVitrine[];
    produtoIdsIncluidos?: ReadonlyArray<string>;
  }) => Promise<ResultadoOperacaoVitrine<RegistroInventarioDiario>>;
}

const BakeryContext = createContext<BakeryContextValue | null>(null);

function abasParaPapel(_papel: PapelUsuario): AbaSistema[] {
  return ['vitrine', 'estoque', 'contagem'];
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

function mapearUnidadeDbParaUi(unidade: UnidadeControleDb): UnidadeVitrine {
  if (unidade === 'bandeja') return 'bdj';
  if (unidade === 'kg') return 'kg';
  return 'un';
}

function mapearUnidadeUiParaDb(unidade: UnidadeVitrine): UnidadeControleDb {
  if (unidade === 'bdj') return 'bandeja';
  if (unidade === 'kg') return 'kg';
  return 'unidade';
}

interface PesoPaesPersistido {
  pesoReferenciaKg: number | null;
  basePesoReferencia: BasePesoReferenciaPaes | null;
}

function carregarPesosPaesSalvos(): Record<string, PesoPaesPersistido> {
  try {
    const bruto = localStorage.getItem(STORAGE_PESOS_PAES_KEY);
    if (!bruto) return {};
    const parsed: unknown = JSON.parse(bruto);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    return parsed as Record<string, PesoPaesPersistido>;
  } catch {
    return {};
  }
}

function persistirPesosPaesSalvos(
  mapa: Record<string, PesoPaesPersistido>
): void {
  try {
    localStorage.setItem(STORAGE_PESOS_PAES_KEY, JSON.stringify(mapa));
  } catch {
    // ignora falha de armazenamento em modo privado
  }
}

function carregarTamanhoFontePorChave(
  chaveStorage: string,
  padrao: number
): number {
  try {
    const salvo = localStorage.getItem(chaveStorage);
    if (salvo === null) return padrao;
    const tamanho = Number(salvo);
    return Number.isFinite(tamanho)
      ? limitarTamanhoFonteGestao(tamanho)
      : padrao;
  } catch {
    return padrao;
  }
}

function carregarContrastePorChave(
  chaveStorage: string,
  padrao: boolean
): boolean {
  try {
    const salvo = localStorage.getItem(chaveStorage);
    if (salvo === 'true') return true;
    if (salvo === 'false') return false;
    return padrao;
  } catch {
    return padrao;
  }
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
  if (categoria === 'tapioca_lanches') return 'misto';
  if (categoria === 'frios') return 'queijo';
  if (categoria === 'outros') return 'torrada';
  return 'pao_frances';
}

function mapearCombinadoBancoParaProdutoUi(
  item: ItemVitrineBancoCombinado,
  categoriaLocalSalva?: CategoriaProdutoVitrine,
  pesoPaesSalvo?: PesoPaesPersistido
): ProdutoSkina {
  const origemFinal: ProdutoSkina['origem'] =
    item.produto.origem ?? obterOrigemPadraoPorSetor(item.produto.categoria);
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
  const pesoReferenciaKg = permiteBandeja
    ? pesoPaesSalvo !== undefined
      ? pesoPaesSalvo.pesoReferenciaKg
      : PADRAO_LOJA_PESO_UNIDADE_PAES_KG
    : null;
  const basePesoReferencia: BasePesoReferenciaPaes | null =
    permiteBandeja && pesoReferenciaKg !== null
      ? pesoPaesSalvo?.basePesoReferencia === 'bdj'
        ? 'bdj'
        : 'un'
      : null;
  const alertaAbertoAtivo =
    item.alertaAberto?.status === 'aberto' ? item.alertaAberto : null;

  const codigoExibicao = decodificarCodigoPdvParaExibicao(
    item.produto.codigo_referencia
  );
  const codigoBarrasInferido = /^\d{8,14}$/.test(codigoExibicao)
    ? codigoExibicao
    : '';

  return {
    id: item.produto.id,
    codigoPdv: codigoExibicao,
    codigoBarras: codigoBarrasInferido,
    nome: item.produto.nome,
    apelidos: [item.produto.nome.toLowerCase()],
    categoria: mapearCategoriaDbParaUi(
      item.produto.categoria,
      origemFinal,
      item.produto.nome,
      item.produto.codigo_referencia,
      categoriaLocalSalva
    ),
    origem: origemFinal,
    icone: escolherIconePorProduto(item.produto.nome, item.produto.categoria),
    unidade,
    top15: true,
    equivalencia: {
      unidadeVenda: unidade,
      capacidadeBandeja: capacidade,
      pesoReferenciaKg,
      basePesoReferencia,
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

function carregarReferenciasTurnoSalvas(): ReferenciaTurnoConferencia[] {
  try {
    const bruto = localStorage.getItem(STORAGE_TURNOS_CONFERENCIAS_KEY);
    if (!bruto) return [];
    const parsed: unknown = JSON.parse(bruto);
    if (!Array.isArray(parsed)) return [];
    const resultado: ReferenciaTurnoConferencia[] = [];
    for (const item of parsed) {
      if (
        !item ||
        typeof item !== 'object' ||
        typeof (item as { dataReferencia?: unknown }).dataReferencia !==
          'string' ||
        typeof (item as { registradoEm?: unknown }).registradoEm !== 'string'
      ) {
        continue;
      }
      const turnoNormalizado = normalizarTurnoConferencia(
        (item as { turno?: string }).turno
      );
      if (!turnoNormalizado) continue;
      resultado.push({
        ...(item as ReferenciaTurnoConferencia),
        turno: turnoNormalizado,
      });
      if (resultado.length >= 200) break;
    }
    return resultado;
  } catch {
    return [];
  }
}

function persistirReferenciasTurnoSalvas(
  lista: ReadonlyArray<ReferenciaTurnoConferencia>
): void {
  try {
    localStorage.setItem(
      STORAGE_TURNOS_CONFERENCIAS_KEY,
      JSON.stringify(lista.slice(0, 200))
    );
  } catch {
    // ignora falha de quota em modo privado
  }
}

interface SnapshotColdStartOffline {
  authUserId: string;
  perfil: PerfilUsuario;
  produtos: ProdutoSkina[];
  ultimasConferencias: HistoricoConferenciaVitrine[];
  salvoEm: string;
}

function carregarSnapshotColdStartOffline(
  authUserId: string
): SnapshotColdStartOffline | null {
  try {
    const bruto = localStorage.getItem(STORAGE_COLD_START_CACHE_KEY);
    if (!bruto) return null;
    const parsed: unknown = JSON.parse(bruto);
    if (!parsed || typeof parsed !== 'object') return null;
    const snap = parsed as SnapshotColdStartOffline;
    if (
      snap.authUserId !== authUserId ||
      !snap.perfil ||
      typeof snap.perfil.id !== 'string' ||
      !Array.isArray(snap.produtos)
    ) {
      return null;
    }
    return {
      ...snap,
      ultimasConferencias: Array.isArray(snap.ultimasConferencias)
        ? snap.ultimasConferencias
        : [],
    };
  } catch {
    return null;
  }
}

function persistirSnapshotColdStartOffline(
  snap: SnapshotColdStartOffline
): void {
  try {
    localStorage.setItem(
      STORAGE_COLD_START_CACHE_KEY,
      JSON.stringify({
        ...snap,
        ultimasConferencias: snap.ultimasConferencias.slice(0, 80),
      })
    );
  } catch {
    // ignora erro de quota em modo privado
  }
}

function limparSnapshotColdStartOffline(): void {
  try {
    localStorage.removeItem(STORAGE_COLD_START_CACHE_KEY);
  } catch {
    // ignora erro em modo privado
  }
}

function carregarChavesLembreteContagemSalvas(): Set<string> {
  const conjunto = new Set<string>();
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const chave = localStorage.key(i);
      if (chave && chave.startsWith(`${PREFIXO_STORAGE_LEMBRETE_CONTAGEM}_`)) {
        conjunto.add(chave);
      }
    }
  } catch {
    // ignora modo privado sem localStorage
  }
  return conjunto;
}

function registrarChaveLembreteContagemSalva(chave: string): void {
  try {
    localStorage.setItem(chave, new Date().toISOString());
    // Limpa chaves antigas (> 14 dias) para manter o storage enxuto
    const chavesAntigas: string[] = [];
    const hojeIso = dataLocalIso();
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(`${PREFIXO_STORAGE_LEMBRETE_CONTAGEM}_`)) {
        const matchData = k.match(/(\d{4}-\d{2}-\d{2})/);
        if (matchData?.[1] && matchData[1] < hojeIso) {
          chavesAntigas.push(k);
        }
      }
    }
    if (chavesAntigas.length > 24) {
      for (const antiga of chavesAntigas.sort().slice(0, chavesAntigas.length - 14)) {
        localStorage.removeItem(antiga);
      }
    }
  } catch {
    // ignora erro de quota
  }
}

function limparParametrosDeepLinkDaUrl(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    const removeu =
      url.searchParams.has('alertaItem') ||
      url.searchParams.has('alertaId') ||
      url.searchParams.has('lembreteContagem') ||
      url.searchParams.has('turnoContagem');
    if (!removeu) return;
    url.searchParams.delete('alertaItem');
    url.searchParams.delete('alertaId');
    url.searchParams.delete('lembreteContagem');
    url.searchParams.delete('turnoContagem');
    const novaUrl = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(window.history.state, '', novaUrl);
  } catch {
    // ignora falha de History API
  }
}

function podarMapaTimestampsAntigos(
  mapa: Map<string, number>,
  agora: number,
  ttlMs: number = TTL_PODAR_ALERTA_MS
): void {
  if (mapa.size < LIMITE_CHAVES_MAPA_ALERTAS) return;
  for (const [chave, ts] of mapa.entries()) {
    if (agora - ts > ttlMs) {
      mapa.delete(chave);
    }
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
  const [focoDeepLinkItemAlerta, setFocoDeepLinkItemAlerta] =
    useState<FocoDeepLinkItemAlerta | null>(null);
  const [focoDeepLinkTurnoBalanco, setFocoDeepLinkTurnoBalanco] =
    useState<FocoDeepLinkTurnoBalanco | null>(null);
  const [rascunhoContagem, setRascunhoContagem] =
    useState<RascunhoContagemVitra>(() => ({
      contagens: {},
      descricao: '',
      dataReferencia: dataLocalIso(),
      turno: 'manha',
    }));
  const comandoDeepLinkPendenteRef =
    useRef<ComandoDeepLinkNotificacao | null>(null);
  const deepLinkNonceRef = useRef<number>(0);
  const gravidadesNotificadasPorProdutoRef = useRef<Map<string, number>>(
    new Map()
  );
  const chavesLembreteDisparadasRef = useRef<Set<string>>(
    carregarChavesLembreteContagemSalvas()
  );
  const [sugestaoReposicaoPosBalanco, setSugestaoReposicaoPosBalanco] =
    useState<SugestaoReposicaoPosBalanco | null>(null);
  const [abaAtiva, setAbaAtiva] = useState<AbaSistema>('vitrine');
  const [toast, setToast] = useState<ToastMensagem | null>(null);
  const [permissaoNotificacao, setPermissaoNotificacao] =
    useState<StatusPermissaoNotificacao>(obterStatusNotificacao);
  const diagnosticoNotificacaoMobile = useMemo(
    () => ({
      ...diagnosticarSuporteNotificacaoMobile(),
      statusPermissao: permissaoNotificacao,
    }),
    [permissaoNotificacao]
  );
  const [modalNotificacaoBloqueadaAberto, setModalNotificacaoBloqueadaAberto] =
    useState<boolean>(false);
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [falhaRedePendente, setFalhaRedePendente] = useState<boolean>(false);
  const [tamanhoFonteGestao, setTamanhoFonteGestao] = useState<number>(() =>
    carregarTamanhoFontePorChave(
      STORAGE_TAMANHO_FONTE_GESTAO_KEY,
      TAMANHO_FONTE_GESTAO_PADRAO
    )
  );
  const [tamanhoFonteBalcao, setTamanhoFonteBalcao] = useState<number>(() =>
    carregarTamanhoFontePorChave(
      STORAGE_TAMANHO_FONTE_BALCAO_KEY,
      TAMANHO_FONTE_BALCAO_PADRAO
    )
  );
  const [altoContrasteGestao, setAltoContrasteGestao] = useState<boolean>(() =>
    carregarContrastePorChave(STORAGE_CONTRASTE_GESTAO_KEY, true)
  );
  const [altoContrasteBalcao, setAltoContrasteBalcao] = useState<boolean>(() =>
    carregarContrastePorChave(STORAGE_CONTRASTE_BALCAO_KEY, false)
  );

  const ehPerfilGestaoAtivo = perfilAtivo?.papel === 'gestao';

  const acessibilidadeVisual = useMemo(
    () =>
      obterEstadoAcessibilidadeVisual(
        perfilAtivo?.papel,
        ehPerfilGestaoAtivo ? tamanhoFonteGestao : tamanhoFonteBalcao,
        ehPerfilGestaoAtivo ? altoContrasteGestao : altoContrasteBalcao
      ),
    [
      perfilAtivo?.papel,
      ehPerfilGestaoAtivo,
      tamanhoFonteGestao,
      tamanhoFonteBalcao,
      altoContrasteGestao,
      altoContrasteBalcao,
    ]
  );

  const ajustarTamanhoFonteGestao = useCallback(
    (variacao: 1 | -1) => {
      if (ehPerfilGestaoAtivo) {
        setTamanhoFonteGestao((atual) => {
          const proximo = limitarTamanhoFonteGestao(atual + variacao);
          if (proximo === atual) return atual;
          try {
            localStorage.setItem(
              STORAGE_TAMANHO_FONTE_GESTAO_KEY,
              String(proximo)
            );
          } catch {
            // ignora erro de armazenamento
          }
          return proximo;
        });
      } else {
        setTamanhoFonteBalcao((atual) => {
          const proximo = limitarTamanhoFonteGestao(atual + variacao);
          if (proximo === atual) return atual;
          try {
            localStorage.setItem(
              STORAGE_TAMANHO_FONTE_BALCAO_KEY,
              String(proximo)
            );
          } catch {
            // ignora erro de armazenamento
          }
          return proximo;
        });
      }
    },
    [ehPerfilGestaoAtivo]
  );

  const alternarContrasteAcessibilidade = useCallback(() => {
    if (ehPerfilGestaoAtivo) {
      setAltoContrasteGestao((atual) => {
        const proximo = !atual;
        try {
          localStorage.setItem(STORAGE_CONTRASTE_GESTAO_KEY, String(proximo));
        } catch {
          // ignora erro de armazenamento
        }
        return proximo;
      });
    } else {
      setAltoContrasteBalcao((atual) => {
        const proximo = !atual;
        try {
          localStorage.setItem(STORAGE_CONTRASTE_BALCAO_KEY, String(proximo));
        } catch {
          // ignora erro de armazenamento
        }
        return proximo;
      });
    }
  }, [ehPerfilGestaoAtivo]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (acessibilidadeVisual.fonteGrandeAtiva) {
      document.documentElement.setAttribute('data-a11y-gestao', 'ativa');
      document.documentElement.style.setProperty(
        '--vitra-a11y-font-size',
        `${acessibilidadeVisual.tamanhoFontePx}px`
      );
    } else {
      document.documentElement.removeAttribute('data-a11y-gestao');
      document.documentElement.style.removeProperty('--vitra-a11y-font-size');
    }
    if (acessibilidadeVisual.altoContrasteAtivo) {
      document.documentElement.setAttribute('data-a11y-contraste', 'ativo');
    } else {
      document.documentElement.removeAttribute('data-a11y-contraste');
    }
    return () => {
      document.documentElement.removeAttribute('data-a11y-gestao');
      document.documentElement.removeAttribute('data-a11y-contraste');
      document.documentElement.style.removeProperty('--vitra-a11y-font-size');
    };
  }, [
    acessibilidadeVisual.fonteGrandeAtiva,
    acessibilidadeVisual.altoContrasteAtivo,
    acessibilidadeVisual.tamanhoFontePx,
  ]);

  const estadoRef = useRef<EstadoVitra>(estado);
  estadoRef.current = estado;

  const perfilRef = useRef<PerfilUsuario | null>(perfilAtivo);
  perfilRef.current = perfilAtivo;

  const ultimasConferenciasRef = useRef<HistoricoConferenciaVitrine[]>(
    ultimasConferencias
  );
  ultimasConferenciasRef.current = ultimasConferencias;

  const syncSeqRef = useRef<number>(0);
  const ultimaSeqAplicadaRef = useRef<number>(0);
  const syncDebounceTimerRef = useRef<number | null>(null);
  const authUserIdSincronizadoRef = useRef<string | null>(null);
  const authUserIdEmCarregamentoRef = useRef<string | null>(null);
  const promiseTransicaoSessaoRef = useRef<Promise<UsuarioRow | null> | null>(
    null
  );
  const loginManualEmCursoRef = useRef<boolean>(false);
  const referenciasTurnoRef = useRef<ReferenciaTurnoConferencia[]>(
    carregarReferenciasTurnoSalvas()
  );

  const registrarReferenciaTurnoConhecida = useCallback(
    (novaRef: ReferenciaTurnoConferencia) => {
      const semDuplicados = referenciasTurnoRef.current.filter(
        (atual) =>
          !(
            (novaRef.id && atual.id === novaRef.id) ||
            (atual.dataReferencia === novaRef.dataReferencia &&
              atual.registradoEm === novaRef.registradoEm &&
              atual.turno === novaRef.turno)
          )
      );
      const atualizadas = [novaRef, ...semDuplicados].slice(0, 200);
      referenciasTurnoRef.current = atualizadas;
      persistirReferenciasTurnoSalvas(atualizadas);
    },
    []
  );
  const alertasLocaisRecentesRef = useRef<Map<string, number>>(new Map());
  const alertasRemotosRecentesRef = useRef<Map<string, number>>(new Map());
  const saldosTempoRealRecentesRef = useRef<Map<string, number>>(new Map());
  const produtosOcupadosSyncRef = useRef<Set<string>>(new Set());
  const salvandoContagemLoteSyncRef = useRef<boolean>(false);
  const cadastrandoProdutoSyncRef = useRef<boolean>(false);
  const ultimoEnvioWhatsAppRef = useRef<number>(0);
  const ultimoEnvioWhatsAppTsRef = useRef<number>(0);
  const categoriasLocaisPorProdutoRef = useRef<
    Map<string, CategoriaProdutoVitrine>
  >(new Map());
  const pesosPaesRef = useRef<Record<string, PesoPaesPersistido>>(
    carregarPesosPaesSalvos()
  );

  const atualizarPesoPaesLocal = useCallback(
    (
      produtoId: string,
      permiteKg: boolean,
      pesoReferenciaKg?: number | null,
      basePesoReferencia?: BasePesoReferenciaPaes | null
    ) => {
      const proximo = { ...pesosPaesRef.current };
      if (!permiteKg) {
        delete proximo[produtoId];
      } else {
        proximo[produtoId] = {
          pesoReferenciaKg:
            pesoReferenciaKg !== undefined &&
            pesoReferenciaKg !== null &&
            pesoReferenciaKg > 0
              ? pesoReferenciaKg
              : null,
          basePesoReferencia:
            pesoReferenciaKg !== undefined &&
            pesoReferenciaKg !== null &&
            pesoReferenciaKg > 0
              ? basePesoReferencia === 'bdj'
                ? 'bdj'
                : 'un'
              : null,
        };
      }
      pesosPaesRef.current = proximo;
      persistirPesosPaesSalvos(proximo);
    },
    []
  );

  const registrarAlertaLocalRecente = useCallback((chave: string) => {
    const agora = Date.now();
    podarMapaTimestampsAntigos(alertasLocaisRecentesRef.current, agora);
    alertasLocaisRecentesRef.current.set(chave, agora);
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
      podarMapaTimestampsAntigos(alertasRemotosRecentesRef.current, agora);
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
    (
      tipo: ToastMensagem['tipo'],
      texto: string,
      opcoes?: { produtoId?: string; ehAlertaReposicao?: boolean }
    ) => {
      if (texto === MENSAGEM_SEM_CONEXAO) {
        return;
      }
      setToast({
        id: `t-${Date.now()}-${Math.random()}`,
        tipo,
        texto,
        ...(opcoes?.produtoId ? { produtoId: opcoes.produtoId } : {}),
        ...(opcoes?.ehAlertaReposicao ? { ehAlertaReposicao: true } : {}),
      });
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
    (
      titulo: string,
      corpo: string,
      tag?: string,
      deepLink?: {
        produtoId: string;
        alertaId?: string | null;
        setor?: CategoriaProdutoVitrine | null;
      }
    ) => {
      notificar('alerta', `${titulo} — ${corpo}`);
      if (estadoRef.current.somAlertasAtivo) {
        tocarAvisoSonoroDiscreto();
      }
      if (obterStatusNotificacao() === 'granted') {
        const parametros = new URLSearchParams({
          alertaItem: deepLink?.produtoId ?? '',
        });
        if (deepLink?.alertaId) {
          parametros.set('alertaId', deepLink.alertaId);
        }
        dispararNotificacaoNativa(
          titulo,
          corpo,
          deepLink
            ? {
                tag,
                data: {
                  tipo: 'alerta_item',
                  abaDestino: 'vitrine',
                  aba: 'vitrine',
                  urlDestino: `/?${parametros.toString()}`,
                  produtoId: deepLink.produtoId,
                  alertaId: deepLink.alertaId ?? null,
                  setor: deepLink.setor ?? null,
                },
              }
            : tag
        );
      }
    },
    [notificar]
  );

  const notificarAlertaProduto = useCallback(
    (
      item: ProdutoSkina,
      nivel?: NivelAlertaDb | null,
      alertaId?: string | null
    ) => {
      const payload = montarPayloadNotificacaoRicaAlerta(
        { ...item, alertaId: alertaId ?? null },
        { nivel, alertaId: alertaId ?? null }
      );
      notificar('alerta', `${payload.titulo} — ${payload.corpo}`, {
        produtoId: item.id,
        ehAlertaReposicao: true,
      });
      if (estadoRef.current.somAlertasAtivo) {
        tocarAvisoSonoroDiscreto();
      }
      if (obterStatusNotificacao() === 'granted') {
        dispararPayloadNotificacaoVitra(payload);
      }
    },
    [notificar]
  );

  const revalidarSessaoEAcessoUsuario = useCallback(async () => {
    if (!supabaseConfigurado || !supabase) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    try {
      const { data, error } = await supabase.auth.getUser();
      const status =
        typeof (error as { status?: unknown } | null)?.status === 'number'
          ? (error as { status: number }).status
          : null;
      if (error && (status === 401 || status === 403)) {
        limparSnapshotColdStartOffline();
        setPerfilAtivo(null);
        authUserIdSincronizadoRef.current = null;
        perfilRef.current = null;
        notificar(
          'alerta',
          'Sua sessão expirou. Faça login novamente para continuar.'
        );
        return;
      }
      if (error) {
        return;
      }
      if (!data.user) {
        limparSnapshotColdStartOffline();
        setPerfilAtivo(null);
        authUserIdSincronizadoRef.current = null;
        perfilRef.current = null;
        notificar(
          'alerta',
          'Sua sessão expirou. Faça login novamente para continuar.'
        );
        return;
      }
      const usuarioAutenticado = data.user;

      const usuarioDb = await obterPerfilAutenticado(usuarioAutenticado.id);
      if (!usuarioDb || !usuarioDb.ativo) {
        limparSnapshotColdStartOffline();
        authUserIdSincronizadoRef.current = null;
        perfilRef.current = null;
        setPerfilAtivo(null);
        setUltimasConferencias([]);
        setSugestaoReposicaoPosBalanco(null);
        setEstado((prev) => ({
          ...prev,
          produtos: [],
          movimentacoes: [],
          inventarios: [],
        }));
        await supabase.auth.signOut().catch(() => undefined);
        notificar(
          'erro',
          'Seu acesso foi desativado pela Gestão. Faça login com uma conta ativa.'
        );
        return;
      }

      if (
        perfilRef.current &&
        (perfilRef.current.papel !== usuarioDb.papel ||
          perfilRef.current.nome !== usuarioDb.nome)
      ) {
        const atualizado = mapearUsuarioDbParaPerfil(
          usuarioDb,
          usuarioAutenticado.email
        );
        perfilRef.current = atualizado;
        setPerfilAtivo(atualizado);
      }
    } catch {
      // Silencioso em oscilação de rede durante revalidação
    }
  }, [notificar]);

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
          carregarUltimasConferenciasNoBanco(400, { maxPaginas: 8 }),
        ]);
        if (seq < ultimaSeqAplicadaRef.current) {
          return;
        }
        ultimaSeqAplicadaRef.current = seq;

        const produtosMapeados = listaCombinada.map((comb) =>
          mapearCombinadoBancoParaProdutoUi(
            comb,
            categoriasLocaisPorProdutoRef.current.get(comb.produto.id),
            pesosPaesRef.current[comb.produto.id]
          )
        );
        for (const p of produtosMapeados) {
          saldosTempoRealRecentesRef.current.set(p.id, p.quantidadeAtual);
        }
        const historicoComTurnos = vincularTurnosConhecidosConferencias(
          historicoConferencias,
          [...referenciasTurnoRef.current, ...estadoRef.current.inventarios]
        );
        setEstado((prev) => ({
          ...prev,
          produtos: produtosMapeados,
        }));
        setUltimasConferencias(historicoComTurnos);
        setFalhaRedePendente(false);

        if (perfilRef.current?.authUserId) {
          persistirSnapshotColdStartOffline({
            authUserId: perfilRef.current.authUserId,
            perfil: perfilRef.current,
            produtos: produtosMapeados,
            ultimasConferencias: historicoComTurnos,
            salvoEm: new Date().toISOString(),
          });
        }

        // Se a leitura retornou 0 produtos de repente, confere se a conta continua ativa (RLS filtra tudo quando inativo)
        if (produtosMapeados.length === 0 && perfilRef.current) {
          void revalidarSessaoEAcessoUsuario();
        }
      } catch (err) {
        if (ehErroDeRede(err)) {
          setFalhaRedePendente(true);
        } else {
          const diag = diagnosticarErroSupabase(
            err,
            'Não foi possível carregar os itens da vitrine'
          );
          notificar('erro', diag.mensagemAmigavel);
          if (diag.sessaoOuPermissaoInvalida) {
            void revalidarSessaoEAcessoUsuario();
          }
        }
      } finally {
        if (mostrarLoader && seq === syncSeqRef.current) {
          setCarregandoVitrine(false);
        }
      }
    },
    [notificar, revalidarSessaoEAcessoUsuario]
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

  const limparEstadoSessaoLocal = useCallback(
    (limparCategoriasLocais: boolean = false) => {
      if (syncDebounceTimerRef.current !== null) {
        window.clearTimeout(syncDebounceTimerRef.current);
        syncDebounceTimerRef.current = null;
      }
      const seqInvalida = ++syncSeqRef.current;
      ultimaSeqAplicadaRef.current = seqInvalida;
      authUserIdSincronizadoRef.current = null;
      authUserIdEmCarregamentoRef.current = null;
      promiseTransicaoSessaoRef.current = null;
      perfilRef.current = null;
      saldosTempoRealRecentesRef.current.clear();
      alertasLocaisRecentesRef.current.clear();
      alertasRemotosRecentesRef.current.clear();
      produtosOcupadosSyncRef.current.clear();
      salvandoContagemLoteSyncRef.current = false;
      cadastrandoProdutoSyncRef.current = false;
      ultimoEnvioWhatsAppRef.current = 0;
      ultimoEnvioWhatsAppTsRef.current = 0;
      if (limparCategoriasLocais) {
        categoriasLocaisPorProdutoRef.current.clear();
      }
      setCarregandoVitrine(false);
      setSalvandoContagemLote(false);
      setProdutosEmOperacao({});
      setSugestaoReposicaoPosBalanco(null);
      setAlertaTempoRealDestaqueId(null);
      setFocoDeepLinkItemAlerta(null);
      setFocoDeepLinkTurnoBalanco(null);
      setRascunhoContagem({
        contagens: {},
        descricao: '',
        dataReferencia: dataLocalIso(),
        turno: 'manha',
      });
      setPerfilAtivo(null);
      setAbaAtiva('vitrine');
      setUltimasConferencias([]);
      setEstado((prev) => ({
        ...prev,
        produtos: [],
        movimentacoes: [],
        inventarios: [],
      }));
    },
    []
  );

  /**
   * Centraliza e deduplica o carregamento de sessão autenticada (boot, onAuthStateChange e login manual)
   * para um mesmo authUserId, evitando queries duplicadas e tratando usuário inativo sem corridas.
   */
  const carregarOuDeduplicarSessaoUsuario = useCallback(
    async (
      authUserId: string,
      email?: string,
      opcoes?: { emitirBoasVindas?: boolean; perfilPreValidado?: UsuarioRow }
    ): Promise<UsuarioRow | null> => {
      if (!supabase) return null;

      if (
        authUserIdSincronizadoRef.current === authUserId &&
        perfilRef.current
      ) {
        if (opcoes?.emitirBoasVindas) {
          notificar(
            'sucesso',
            `Skina do Pão · Bem-vindo(a), ${perfilRef.current.nome}.`
          );
        }
        return {
          id: perfilRef.current.id,
          auth_user_id: perfilRef.current.authUserId,
          nome: perfilRef.current.nome,
          papel: perfilRef.current.papel,
          ativo: true,
          criado_em: '',
        };
      }

      if (
        authUserIdEmCarregamentoRef.current === authUserId &&
        promiseTransicaoSessaoRef.current
      ) {
        const resultadoEmVoo = await promiseTransicaoSessaoRef.current;
        if (resultadoEmVoo && opcoes?.emitirBoasVindas && perfilRef.current) {
          notificar(
            'sucesso',
            `Skina do Pão · Bem-vindo(a), ${perfilRef.current.nome}.`
          );
        }
        return resultadoEmVoo;
      }

      authUserIdEmCarregamentoRef.current = authUserId;
      if (syncDebounceTimerRef.current !== null) {
        window.clearTimeout(syncDebounceTimerRef.current);
        syncDebounceTimerRef.current = null;
      }
      const seqBase = ++syncSeqRef.current;
      ultimaSeqAplicadaRef.current = seqBase;

      saldosTempoRealRecentesRef.current.clear();
      alertasLocaisRecentesRef.current.clear();
      alertasRemotosRecentesRef.current.clear();
      produtosOcupadosSyncRef.current.clear();
      cadastrandoProdutoSyncRef.current = false;
      setProdutosEmOperacao({});
      setSugestaoReposicaoPosBalanco(null);
      setUltimasConferencias([]);
      setEstado((prev) => ({
        ...prev,
        produtos: [],
        movimentacoes: [],
        inventarios: [],
      }));
      setCarregandoVitrine(true);

      const tarefa = (async (): Promise<UsuarioRow | null> => {
        try {
          const usuarioDb =
            opcoes?.perfilPreValidado ??
            (await obterPerfilAutenticado(authUserId));

          if (authUserIdEmCarregamentoRef.current !== authUserId) {
            return null;
          }

          if (!usuarioDb || !usuarioDb.ativo) {
            limparEstadoSessaoLocal(false);
            await supabase.auth.signOut().catch(() => undefined);
            return null;
          }

          const novoPerfil = mapearUsuarioDbParaPerfil(usuarioDb, email);
          authUserIdSincronizadoRef.current = authUserId;
          perfilRef.current = novoPerfil;
          setPerfilAtivo(novoPerfil);
          setAbaAtiva('vitrine');

          await sincronizarVitrineDoBanco(true);
          return usuarioDb;
        } catch (err) {
          if (
            ehErroDeRede(err) &&
            authUserIdEmCarregamentoRef.current === authUserId
          ) {
            setFalhaRedePendente(true);
            const cacheOffline = carregarSnapshotColdStartOffline(authUserId);
            if (cacheOffline) {
              authUserIdSincronizadoRef.current = authUserId;
              perfilRef.current = cacheOffline.perfil;
              setPerfilAtivo(cacheOffline.perfil);
              setAbaAtiva('vitrine');
              setUltimasConferencias(cacheOffline.ultimasConferencias);
              setEstado((prev) => ({
                ...prev,
                produtos: cacheOffline.produtos,
              }));
              setCarregandoVitrine(false);
              return {
                id: cacheOffline.perfil.id,
                auth_user_id: cacheOffline.perfil.authUserId,
                nome: cacheOffline.perfil.nome,
                papel: cacheOffline.perfil.papel,
                ativo: true,
                criado_em: '',
              };
            }
          }
          if (authUserIdEmCarregamentoRef.current === authUserId) {
            authUserIdEmCarregamentoRef.current = null;
            authUserIdSincronizadoRef.current = null;
            perfilRef.current = null;
            setCarregandoVitrine(false);
            setPerfilAtivo(null);
          }
          throw err;
        } finally {
          if (authUserIdEmCarregamentoRef.current === authUserId) {
            authUserIdEmCarregamentoRef.current = null;
            promiseTransicaoSessaoRef.current = null;
          }
        }
      })();

      promiseTransicaoSessaoRef.current = tarefa;
      const resultado = await tarefa;

      if (resultado && opcoes?.emitirBoasVindas && perfilRef.current) {
        notificar(
          'sucesso',
          `Skina do Pão · Bem-vindo(a), ${perfilRef.current.nome}.`
        );
      }

      return resultado;
    },
    [limparEstadoSessaoLocal, sincronizarVitrineDoBanco, notificar]
  );

  // Gerenciamento da sessão real via getSession() e onAuthStateChange()
  useEffect(() => {
    if (!supabaseConfigurado || !supabase) {
      setCarregandoSessao(false);
      return;
    }

    let cancelado = false;
    const client = supabase;

    void (async () => {
      try {
        const {
          data: { session },
        } = await client.auth.getSession();

        if (cancelado) return;

        if (session?.user && !loginManualEmCursoRef.current) {
          await carregarOuDeduplicarSessaoUsuario(
            session.user.id,
            session.user.email
          );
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
        if (!loginManualEmCursoRef.current) {
          setFocoDeepLinkItemAlerta(null);
          setFocoDeepLinkTurnoBalanco(null);
          limparEstadoSessaoLocal(false);
        }
        return;
      }

      if (
        (event === 'INITIAL_SESSION' ||
          event === 'SIGNED_IN' ||
          event === 'TOKEN_REFRESHED' ||
          event === 'USER_UPDATED') &&
        session?.user
      ) {
        if (loginManualEmCursoRef.current) {
          return;
        }
        if (
          authUserIdSincronizadoRef.current === session.user.id ||
          authUserIdEmCarregamentoRef.current === session.user.id
        ) {
          return;
        }

        void carregarOuDeduplicarSessaoUsuario(
          session.user.id,
          session.user.email
        ).catch((err) => {
          if (!cancelado && ehErroDeRede(err)) {
            setFalhaRedePendente(true);
          }
        });
      }
    });

    return () => {
      cancelado = true;
      subscription.unsubscribe();
    };
  }, [carregarOuDeduplicarSessaoUsuario, limparEstadoSessaoLocal]);

  // Assinatura Realtime (Postgres Changes + Broadcast) em estoque_vitrine, alertas_reposicao e produtos
  const perfilAtivoId = perfilAtivo?.id ?? null;

  useEffect(() => {
    if (!supabaseConfigurado || !perfilAtivoId) return;

    const cancelarAssinatura = assinarVitrineTempoReal({
      onEstoqueChange: (payload) => {
        if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
          const prodId = payload.new.produto_id;
          const novoSaldo = payload.new.saldo_atual;
          const novoMinimo = payload.new.estoque_minimo;
          const novoIdeal = payload.new.estoque_ideal;
          saldosTempoRealRecentesRef.current.set(prodId, novoSaldo);

          setEstado((prev) => ({
            ...prev,
            produtos: prev.produtos.map((p) => {
              if (p.id !== prodId) return p;
              const encerrouPorSaldo = novoSaldo > novoMinimo;
              return {
                ...p,
                quantidadeAtual: novoSaldo,
                estoqueMinimo: novoMinimo,
                estoqueIdeal: novoIdeal,
                ...(encerrouPorSaldo
                  ? {
                      solicitacaoReposicaoAberta: false,
                      nivelAlertaAberto: null,
                    }
                  : {}),
                atualizadoEm: payload.new.atualizado_em,
              };
            }),
          }));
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
          categoriasLocaisPorProdutoRef.current.delete(idRemovido);
          setAlertaTempoRealDestaqueId((prev) =>
            prev === idRemovido ? null : prev
          );
          setToast((atual) =>
            atual?.produtoId === idRemovido ? null : atual
          );
          setEstado((prev) => ({
            ...prev,
            produtos: removerProdutoDeLista(prev.produtos, idRemovido),
          }));
        } else if (
          payload.eventType === 'UPDATE' &&
          payload.new.categoria !== 'outros'
        ) {
          categoriasLocaisPorProdutoRef.current.delete(payload.new.id);
        }
      },
      onAlertaChange: (payload) => {
        if (payload.eventType === 'DELETE' && payload.old?.produto_id) {
          const idResolvido = payload.old.produto_id;
          setAlertaTempoRealDestaqueId((prev) =>
            prev === idResolvido ? null : prev
          );
          setToast((atual) =>
            atual?.ehAlertaReposicao && atual.produtoId === idResolvido
              ? null
              : atual
          );
          setEstado((prev) => ({
            ...prev,
            produtos: prev.produtos.map((p) =>
              p.id === idResolvido
                ? {
                    ...p,
                    solicitacaoReposicaoAberta: false,
                    nivelAlertaAberto: null,
                  }
                : p
            ),
          }));
          return;
        }

        if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
          const novo = payload.new;
          if (novo.status === 'resolvido') {
            setAlertaTempoRealDestaqueId((prev) =>
              prev === novo.produto_id ? null : prev
            );
            setToast((atual) =>
              atual?.ehAlertaReposicao && atual.produtoId === novo.produto_id
                ? null
                : atual
            );
            setEstado((prev) => ({
              ...prev,
              produtos: prev.produtos.map((p) =>
                p.id === novo.produto_id
                  ? {
                      ...p,
                      solicitacaoReposicaoAberta: false,
                      nivelAlertaAberto: null,
                    }
                  : p
              ),
            }));
            return;
          }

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
                  novo.nivel,
                  novo.id
                );
              } else {
                dispararAlertaCritico(
                  novo.nivel === 'critico'
                    ? 'Urgente · Alerta na Vitrine'
                    : 'Atenção · Alerta na Vitrine',
                  'Um produto entrou em alerta de reposição na vitrine.',
                  `vitra-alerta-${novo.produto_id}`,
                  {
                    produtoId: novo.produto_id,
                    alertaId: novo.id,
                    setor: null,
                  }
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
          setToast((atual) =>
            atual?.produtoId === idRemovido ? null : atual
          );
          setEstado((prev) => ({
            ...prev,
            produtos: removerProdutoDeLista(prev.produtos, idRemovido),
          }));
          return;
        }
        if (
          payload.acao === 'produto' &&
          payload.produtoId &&
          payload.pesoReferenciaKg !== undefined
        ) {
          atualizarPesoPaesLocal(
            payload.produtoId,
            payload.pesoReferenciaKg !== null,
            payload.pesoReferenciaKg,
            payload.basePesoReferencia ?? 'un'
          );
        }
        if (
          payload.acao === 'contagem' &&
          payload.turno &&
          payload.dataReferencia &&
          payload.registradoEm
        ) {
          registrarReferenciaTurnoConhecida({
            dataReferencia: payload.dataReferencia,
            turno: payload.turno,
            ...(payload.horarioConclusao
              ? { horarioConclusao: payload.horarioConclusao }
              : {}),
            ...(payload.descricao ? { descricao: payload.descricao } : {}),
            registradoEm: payload.registradoEm,
          });
          return;
        }
        if (payload.acao === 'reposicao' && payload.produtoId) {
          setAlertaTempoRealDestaqueId((prev) =>
            prev === payload.produtoId ? null : prev
          );
          setToast((atual) =>
            atual?.ehAlertaReposicao && atual.produtoId === payload.produtoId
              ? null
              : atual
          );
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
          const nivelBroadcast =
            payload.nivel ?? prod?.nivelAlertaAberto ?? 'atencao';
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
                  nivelAlertaAberto: nivelBroadcast,
                },
                nivelBroadcast,
                payload.alertaId ?? null
              );
            } else {
              const nomeProduto = payload.produtoNome ?? 'Produto da vitrine';
              dispararAlertaCritico(
                `Alerta na Vitrine · ${nomeProduto}`,
                `${nomeProduto} precisa de atenção na vitrine.`,
                idAlvo ? `vitra-alerta-${idAlvo}` : undefined,
                idAlvo
                  ? {
                      produtoId: idAlvo,
                      alertaId: payload.alertaId ?? null,
                      setor: null,
                    }
                  : undefined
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
    registrarReferenciaTurnoConhecida,
  ]);

  const definirSessaoAutenticada = useCallback(
    async (usuarioDb: UsuarioRow, email?: string) => {
      const authId = usuarioDb.auth_user_id ?? usuarioDb.id;
      await carregarOuDeduplicarSessaoUsuario(authId, email, {
        emitirBoasVindas: true,
        perfilPreValidado: usuarioDb,
      });
    },
    [carregarOuDeduplicarSessaoUsuario]
  );

  const autenticarComCredenciais = useCallback(
    async (
      email: string,
      senha: string
    ): Promise<ResultadoOperacaoVitrine> => {
      if (!supabaseConfigurado || !supabase) {
        return {
          ok: false,
          erro: 'Configuração ausente: defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no arquivo .env.local e reinicie o servidor.',
        };
      }

      loginManualEmCursoRef.current = true;
      try {
        const { data, error: authError } =
          await supabase.auth.signInWithPassword({
            email: email.trim().toLowerCase(),
            password: senha,
          });

        if (authError || !data.user) {
          return {
            ok: false,
            erro: authError?.message ?? 'Falha na autenticação com o Supabase.',
          };
        }

        const perfilUsuario = await obterPerfilAutenticado(data.user.id);
        if (!perfilUsuario || !perfilUsuario.ativo) {
          limparEstadoSessaoLocal(false);
          await supabase.auth.signOut().catch(() => undefined);
          return {
            ok: false,
            erro: 'Sua conta foi autenticada, mas não está vinculada ou ativa em public.usuarios. Solicite a ativação do acesso à gestão.',
          };
        }

        await carregarOuDeduplicarSessaoUsuario(data.user.id, data.user.email, {
          emitirBoasVindas: true,
          perfilPreValidado: perfilUsuario,
        });
        return { ok: true };
      } catch (err) {
        limparEstadoSessaoLocal(false);
        await supabase.auth.signOut().catch(() => undefined);
        return {
          ok: false,
          erro:
            err instanceof Error
              ? err.message
              : 'Erro inesperado ao validar o acesso na vitrine.',
        };
      } finally {
        loginManualEmCursoRef.current = false;
      }
    },
    [carregarOuDeduplicarSessaoUsuario, limparEstadoSessaoLocal]
  );

  const logout = useCallback(async () => {
    limparSnapshotColdStartOffline();
    setToast(null);
    setAlertaTempoRealDestaqueId(null);
    setFocoDeepLinkItemAlerta(null);
    setFocoDeepLinkTurnoBalanco(null);
    limparEstadoSessaoLocal(true);
    if (supabase) {
      await supabase.auth.signOut().catch(() => undefined);
    }
  }, [limparEstadoSessaoLocal]);

  const abasPermitidas = useMemo<AbaSistema[]>(() => {
    if (!perfilAtivo) return ['vitrine'];
    return abasParaPapel(perfilAtivo.papel);
  }, [perfilAtivo]);

  const selecionarAba = useCallback(
    (aba: AbaSistema) => {
      if (!perfilAtivo) return;
      if (!abasParaPapel(perfilAtivo.papel).includes(aba)) return;
      setAbaAtiva(aba);
      if (aba === 'contagem' && supabaseConfigurado) {
        agendarSincronizacaoTempoReal();
      }
    },
    [perfilAtivo, agendarSincronizacaoTempoReal]
  );

  const limparSugestaoReposicaoPosBalanco = useCallback(() => {
    setSugestaoReposicaoPosBalanco(null);
  }, []);

  const atualizarRascunhoContagem = useCallback(
    (
      atualizacao:
        | Partial<RascunhoContagemVitra>
        | ((atual: RascunhoContagemVitra) => RascunhoContagemVitra)
    ) => {
      setRascunhoContagem((atual) =>
        typeof atualizacao === 'function'
          ? atualizacao(atual)
          : { ...atual, ...atualizacao }
      );
    },
    []
  );

  const limparRascunhoContagem = useCallback(() => {
    setRascunhoContagem({
      contagens: {},
      descricao: '',
      dataReferencia: dataLocalIso(),
      turno: 'manha',
    });
  }, []);

  const focarItemPorDeepLink = useCallback(
    (produtoId: string, alertaId?: string | null) => {
      if (!produtoId) return;
      setAbaAtiva('vitrine');
      setFocoDeepLinkItemAlerta({
        produtoId,
        alertaId: alertaId ?? null,
        nonce: ++deepLinkNonceRef.current,
      });
      limparParametrosDeepLinkDaUrl();
    },
    []
  );

  const consumirFocoDeepLinkItemAlerta = useCallback(() => {
    setFocoDeepLinkItemAlerta(null);
  }, []);

  const consumirFocoDeepLinkTurnoBalanco = useCallback(() => {
    setFocoDeepLinkTurnoBalanco(null);
  }, []);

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

  const enviarNotificacaoTesteItemFalta = useCallback(async () => {
    const item = estadoRef.current.produtos.find(
      (produto) =>
        classificarStatusVitrine(
          produto.quantidadeAtual,
          produto.estoqueMinimo,
          produto.estoqueIdeal
        ) !== 'abastecido'
    );
    if (!item) {
      notificar('alerta', 'Não há item em falta para testar.');
      return;
    }
    const payload = montarPayloadNotificacaoRicaAlerta(item);
    dispararPayloadNotificacaoVitra(payload);
  }, [notificar]);

  const enviarNotificacaoTesteLembreteContagem = useCallback(
    async (turno: TurnoConferencia = 'manha') => {
      const payload = montarPayloadNotificacaoLembreteContagem(turno);
      dispararPayloadNotificacaoVitra(payload);
    },
    []
  );

  useEffect(() => {
    const processarComando = (comando: ComandoDeepLinkNotificacao | null) => {
      if (!comando) return;
      if (comando.tipo === 'focar_item_alerta') {
        setAbaAtiva('vitrine');
        setFocoDeepLinkItemAlerta({
          produtoId: comando.produtoId,
          alertaId: comando.alertaId ?? null,
          nonce: ++deepLinkNonceRef.current,
        });
        limparParametrosDeepLinkDaUrl();
        return;
      }
      setAbaAtiva('contagem');
      setFocoDeepLinkTurnoBalanco({
        turno: comando.turno,
        nonce: ++deepLinkNonceRef.current,
      });
      limparParametrosDeepLinkDaUrl();
    };

    processarComando(
      extrairComandoDeepLinkDeSearchParams(
        typeof window !== 'undefined' ? window.location.search : ''
      )
    );

    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }
    const handleMessage = (event: MessageEvent<unknown>) => {
      processarComando(extrairComandoDeepLinkDeMensagemSw(event.data));
    };
    navigator.serviceWorker.addEventListener('message', handleMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleMessage);
    };
  }, []);

  const fecharModalNotificacaoBloqueada = useCallback(() => {
    setModalNotificacaoBloqueadaAberto(false);
  }, []);

  const alternarSomAlertas = useCallback(() => {
    const novoValor = !estadoRef.current.somAlertasAtivo;
    setEstado((prev) => ({ ...prev, somAlertasAtivo: novoValor }));
    if (novoValor) tocarAvisoSonoroDiscreto();
  }, []);

  const verificarConexaoAntesDeGravar = useCallback((): boolean => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setOnline(false);
      setFalhaRedePendente(true);
      return false;
    }
    if (!online) {
      setFalhaRedePendente(true);
      return false;
    }
    return true;
  }, [online]);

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
      if (produtosOcupadosSyncRef.current.has(produtoId)) {
        return {
          ok: false,
          erro: 'Operação já em andamento para este produto.',
        };
      }

      const prod = estadoRef.current.produtos.find((p) => p.id === produtoId);
      if (!prod) {
        return { ok: false, erro: 'Produto não encontrado na vitrine.' };
      }

      const validacaoContagem = validarQuantidadeContagemVitrine(
        Math.round(novaQuantidade)
      );
      if (!validacaoContagem.valido || validacaoContagem.quantidade === null) {
        const msgLimite =
          validacaoContagem.erro ?? MENSAGEM_LIMITE_MAXIMO_CONTAGEM;
        notificar('erro', msgLimite);
        return { ok: false, erro: msgLimite };
      }

      const qtdLimpa = validacaoContagem.quantidade;
      const saldoAnterior = prod.quantidadeAtual;

      marcarProdutoOcupado(produtoId, true);
      if (qtdLimpa <= prod.estoqueMinimo) {
        registrarAlertaLocalRecente(prod.id);
      }
      try {
        const criadoEmAvulsoIso = aplicarMarcadorAjusteAvulsoEmTimestamp(
          new Date().toISOString()
        );
        await registrarContagemDigitadaNoBanco({
          produtoId: prod.id,
          usuarioId: perfilAtivo.id,
          quantidadeDigitada: qtdLimpa,
          saldoAnterior,
          estoqueMinimo: prod.estoqueMinimo,
          criadoEm: criadoEmAvulsoIso,
          atualizarSaldoAoVivo: true,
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
            nivelCalculado,
            null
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
          return { ok: false, erro: MENSAGEM_SEM_CONEXAO };
        }
        const diag = diagnosticarErroSupabase(
          err,
          'Falha ao salvar contagem no Supabase'
        );
        if (diag.sessaoOuPermissaoInvalida) {
          void revalidarSessaoEAcessoUsuario();
        }
        notificar('erro', diag.mensagemAmigavel);
        return { ok: false, erro: diag.mensagemAmigavel };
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
      revalidarSessaoEAcessoUsuario,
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
      if (cadastrandoProdutoSyncRef.current) {
        return {
          ok: false,
          erro: 'Um cadastro de produto já está em andamento.',
        };
      }
      const nomeLimpo = params.nome.trim();
      if (!nomeLimpo) {
        return { ok: false, erro: 'Informe o nome do produto.' };
      }
      if (/^0*99$/.test(params.codigoPdv.trim())) {
        return {
          ok: false,
          erro: 'Código 99 (Produto Diverso) não é permitido. Use um código específico.',
        };
      }
      const codigoPdvLimpo = params.codigoPdv.trim();
      if (codigoPdvLimpo !== '' && /^0+$/.test(codigoPdvLimpo)) {
        return {
          ok: false,
          erro: 'Código inválido: informe um código diferente de zeros.',
        };
      }

      const validacaoSaldoInicial = validarQuantidadeContagemVitrine(
        Math.round(params.saldoInicial)
      );
      if (
        !validacaoSaldoInicial.valido ||
        validacaoSaldoInicial.quantidade === null
      ) {
        return {
          ok: false,
          erro: validacaoSaldoInicial.erro ?? MENSAGEM_LIMITE_MAXIMO_CONTAGEM,
        };
      }

      const validacaoEstoque = validarParametrosEstoqueProduto(
        params.estoqueMinimo,
        params.estoqueIdeal
      );
      if (!validacaoEstoque.valido) {
        return { ok: false, erro: validacaoEstoque.erro };
      }

      const codigoParaBanco = params.codigoPdv.trim();

      const origemFinal: OrigemProdutoDb =
        params.origemProduto || obterOrigemPadraoPorSetor(params.categoria);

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

      const configPeso = normalizarPesoReferenciaPaes({
        setor: params.categoria,
        origem: origemFinal,
        pesoReferenciaKg: params.pesoReferenciaKg,
        basePesoReferencia: params.basePesoReferencia,
      });
      if (!configPeso.valido) {
        return {
          ok: false,
          erro: configPeso.erro ?? MENSAGEM_PESO_REFERENCIA_INVALIDO,
        };
      }

      cadastrandoProdutoSyncRef.current = true;
      try {
        const criado = await cadastrarProdutoVitrineNoBanco({
          usuarioId: perfilAtivo.id,
          papelUsuario: perfilAtivo.papel,
          codigoReferencia: codigoParaBanco,
          nome: nomeLimpo,
          categoria: mapearCategoriaUiParaDb(params.categoria),
          origem: origemFinal,
          unidadeControle: configBandeja.unidadeControleDb,
          capacidadeBandeja: configBandeja.capacidadeBandeja,
          saldoAtual: validacaoSaldoInicial.quantidade,
          estoqueMinimo: params.estoqueMinimo,
          estoqueIdeal: params.estoqueIdeal,
        });

        categoriasLocaisPorProdutoRef.current.set(
          criado.produto.id,
          params.categoria
        );
        atualizarPesoPaesLocal(
          criado.produto.id,
          configPeso.permiteKg,
          configPeso.pesoReferenciaKg,
          configPeso.basePesoReferencia
        );

        if (criado.alertaAberto) {
          registrarAlertaLocalRecente(criado.produto.id);
        }

        void notificarMudancaVitrineBroadcast({
          acao: 'produto',
          produtoId: criado.produto.id,
          produtoNome: nomeLimpo,
          pesoReferenciaKg: configPeso.pesoReferenciaKg,
          basePesoReferencia: configPeso.basePesoReferencia,
        });

        setFalhaRedePendente(false);
        const novoProdutoUi = mapearCombinadoBancoParaProdutoUi(
          criado,
          params.categoria,
          pesosPaesRef.current[criado.produto.id]
        );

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
          return { ok: false, erro: MENSAGEM_SEM_CONEXAO };
        }
        const diag = diagnosticarErroSupabase(
          err,
          'Erro ao cadastrar produto na vitrine'
        );
        if (diag.sessaoOuPermissaoInvalida) {
          void revalidarSessaoEAcessoUsuario();
        }
        return { ok: false, erro: diag.mensagemAmigavel };
      } finally {
        cadastrandoProdutoSyncRef.current = false;
      }
    },
    [
      perfilAtivo,
      verificarConexaoAntesDeGravar,
      atualizarPesoPaesLocal,
      registrarAlertaLocalRecente,
      agendarSincronizacaoTempoReal,
      notificarAlertaProduto,
      notificar,
      revalidarSessaoEAcessoUsuario,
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
      if (/^0*99$/.test(params.codigoPdv.trim())) {
        return {
          ok: false,
          erro: 'Código 99 (Produto Diverso) não é permitido. Use um código específico.',
        };
      }

      const validacaoSaldoEdicao = validarQuantidadeContagemVitrine(
        Math.round(params.saldoInicial)
      );
      if (
        !validacaoSaldoEdicao.valido ||
        validacaoSaldoEdicao.quantidade === null
      ) {
        return {
          ok: false,
          erro: validacaoSaldoEdicao.erro ?? MENSAGEM_LIMITE_MAXIMO_CONTAGEM,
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
        params.origemProduto || obterOrigemPadraoPorSetor(params.categoria);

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

      const configPeso = normalizarPesoReferenciaPaes({
        setor: params.categoria,
        origem: origemFinal,
        pesoReferenciaKg: params.pesoReferenciaKg,
        basePesoReferencia: params.basePesoReferencia,
      });
      if (!configPeso.valido) {
        return {
          ok: false,
          erro: configPeso.erro ?? MENSAGEM_PESO_REFERENCIA_INVALIDO,
        };
      }
      if (produtosOcupadosSyncRef.current.has(produtoId)) {
        return {
          ok: false,
          erro: 'Atualização já em andamento para este produto.',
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
          saldoAtual: validacaoSaldoEdicao.quantidade,
          estoqueMinimo: params.estoqueMinimo,
          estoqueIdeal: params.estoqueIdeal,
        });

        categoriasLocaisPorProdutoRef.current.set(produtoId, params.categoria);
        atualizarPesoPaesLocal(
          produtoId,
          configPeso.permiteKg,
          configPeso.pesoReferenciaKg,
          configPeso.basePesoReferencia
        );

        void notificarMudancaVitrineBroadcast({
          acao: 'produto',
          produtoId,
          produtoNome: nomeLimpo,
          pesoReferenciaKg: configPeso.pesoReferenciaKg,
          basePesoReferencia: configPeso.basePesoReferencia,
        });

        setFalhaRedePendente(false);
        const produtoAtualizadoUi = mapearCombinadoBancoParaProdutoUi(
          atualizado,
          params.categoria,
          pesosPaesRef.current[produtoId]
        );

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
          return { ok: false, erro: MENSAGEM_SEM_CONEXAO };
        }
        const diag = diagnosticarErroSupabase(
          err,
          'Erro ao atualizar produto na vitrine'
        );
        if (diag.sessaoOuPermissaoInvalida) {
          void revalidarSessaoEAcessoUsuario();
        }
        return { ok: false, erro: diag.mensagemAmigavel };
      } finally {
        marcarProdutoOcupado(produtoId, false);
      }
    },
    [
      perfilAtivo,
      verificarConexaoAntesDeGravar,
      atualizarPesoPaesLocal,
      marcarProdutoOcupado,
      agendarSincronizacaoTempoReal,
      notificar,
      revalidarSessaoEAcessoUsuario,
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
      if (produtosOcupadosSyncRef.current.has(produtoId)) {
        return {
          ok: false,
          erro: 'Operação já em andamento para este produto.',
        };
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
          return { ok: false, erro: MENSAGEM_SEM_CONEXAO };
        }
        const diag = diagnosticarErroSupabase(
          err,
          'Erro ao remover produto da vitrine'
        );
        if (diag.sessaoOuPermissaoInvalida) {
          void revalidarSessaoEAcessoUsuario();
        }
        notificar('erro', diag.mensagemAmigavel);
        return { ok: false, erro: diag.mensagemAmigavel };
      } finally {
        marcarProdutoOcupado(produtoId, false);
      }
    },
    [
      perfilAtivo,
      verificarConexaoAntesDeGravar,
      atualizarPesoPaesLocal,
      marcarProdutoOcupado,
      agendarSincronizacaoTempoReal,
      notificar,
      revalidarSessaoEAcessoUsuario,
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

      const qtdCandidata =
        quantidade !== undefined
          ? Math.round(quantidade)
          : calcularQuantidadeSugeridaReposicao(prod);
      const validacaoRepor = validarQuantidadeReposicaoVitrine(qtdCandidata);
      if (
        (origem === 'vitrine' && quantidade === undefined) ||
        !validacaoRepor.valido ||
        validacaoRepor.quantidade === null
      ) {
        const msgQtd =
          validacaoRepor.erro ?? MENSAGEM_LIMITE_MAXIMO_REPOSICAO;
        notificar('erro', msgQtd);
        return { ok: false, erro: msgQtd };
      }

      const qtd = validacaoRepor.quantidade;
      if (prod.quantidadeAtual + qtd > LIMITE_MAXIMO_QUANTIDADE_VITRINE) {
        const msgMaxSaldo = `O saldo na vitrine não pode ultrapassar ${LIMITE_MAXIMO_QUANTIDADE_VITRINE} ${prod.unidade}.`;
        notificar('erro', msgMaxSaldo);
        return { ok: false, erro: msgMaxSaldo };
      }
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
          return { ok: false, erro: MENSAGEM_SEM_CONEXAO };
        }
        const diag = diagnosticarErroSupabase(
          err,
          'Falha ao gravar reposição no Supabase'
        );
        if (diag.sessaoOuPermissaoInvalida) {
          void revalidarSessaoEAcessoUsuario();
        }
        notificar('erro', diag.mensagemAmigavel);
        return { ok: false, erro: diag.mensagemAmigavel };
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
      revalidarSessaoEAcessoUsuario,
    ]
  );

  // === Sinalização unificada de reposição em qualquer estado (Zerado, Crítico ou Atenção) ===
  const solicitarReposicao = useCallback(
    async (
      produtoId: string,
      nivel?: NivelAlertaDb
    ): Promise<ResultadoOperacaoVitrine> => {
      if (!perfilAtivo) {
        const msgSessao = 'Sessão expirada. Faça login novamente.';
        notificar('erro', msgSessao);
        return { ok: false, erro: msgSessao };
      }
      if (!verificarConexaoAntesDeGravar()) {
        return { ok: false, erro: MENSAGEM_SEM_CONEXAO };
      }
      if (produtosOcupadosSyncRef.current.has(produtoId)) {
        return {
          ok: false,
          erro: 'Solicitação já em andamento para este produto.',
        };
      }

      const prod = estadoRef.current.produtos.find((p) => p.id === produtoId);
      if (!prod) {
        const msgNaoEncontrado = 'Produto não encontrado na vitrine.';
        notificar('erro', msgNaoEncontrado);
        return { ok: false, erro: msgNaoEncontrado };
      }

      const nivelSolicitado: NivelAlertaDb =
        prod.quantidadeAtual <= 0 ||
        prod.quantidadeAtual <= prod.estoqueMinimo ||
        nivel === 'critico'
          ? 'critico'
          : 'atencao';

      marcarProdutoOcupado(produtoId, true);
      registrarAlertaLocalRecente(prod.id);
      try {
        const { alerta, nivelElevado } = await solicitarReposicaoNoBanco({
          produtoId: prod.id,
          usuarioId: perfilAtivo.id,
          nivel: nivelSolicitado,
        });

        setFalhaRedePendente(false);
        const agoraIso = new Date().toISOString();
        const nivelFinal: NivelAlertaDb =
          nivelSolicitado === 'critico' || nivelElevado
            ? 'critico'
            : alerta.nivel;

        const prodAtualizado: ProdutoSkina = {
          ...prod,
          solicitacaoReposicaoAberta: alerta.status === 'aberto',
          nivelAlertaAberto: nivelFinal,
          atualizadoEm: agoraIso,
        };

        setEstado((prev) => ({
          ...prev,
          produtos: prev.produtos.map((p) =>
            p.id === produtoId ? prodAtualizado : p
          ),
        }));

        void notificarMudancaVitrineBroadcast({
          acao: 'alerta',
          produtoId: prod.id,
          alertaId: alerta.id,
          produtoNome: prod.nome,
          abertoPor: perfilAtivo.id,
          nivel: nivelFinal,
        });

        setAlertaTempoRealDestaqueId(prod.id);

        const textoConfirmacao = descreverConfirmacaoSolicitacaoReposicao(
          prodAtualizado,
          nivelFinal
        );
        notificar('sucesso', textoConfirmacao);

        if (estadoRef.current.somAlertasAtivo) {
          tocarAvisoSonoroDiscreto();
        }
        if (obterStatusNotificacao() === 'granted') {
          const payload = montarPayloadNotificacaoRicaAlerta(
            { ...prodAtualizado, alertaId: alerta.id },
            { nivel: nivelFinal, alertaId: alerta.id }
          );
          dispararPayloadNotificacaoVitra(payload);
        }

        agendarSincronizacaoTempoReal();
        return { ok: true };
      } catch (err) {
        alertasLocaisRecentesRef.current.delete(prod.id);
        if (ehErroDeRede(err)) {
          setFalhaRedePendente(true);
          return { ok: false, erro: MENSAGEM_SEM_CONEXAO };
        }
        const diag = diagnosticarErroSupabase(
          err,
          'Falha ao registrar solicitação de reposição no Supabase'
        );
        if (diag.sessaoOuPermissaoInvalida) {
          void revalidarSessaoEAcessoUsuario();
        }
        notificar('erro', diag.mensagemAmigavel);
        return { ok: false, erro: diag.mensagemAmigavel };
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
      notificar,
      revalidarSessaoEAcessoUsuario,
    ]
  );

  // === Contagem Digitada / Balanço em Lote (suporta todos os produtos ou setores selecionados) ===
  const salvarContagemVitrine = useCallback(
    async (params: {
      dataReferencia: string;
      turno: TurnoConferencia;
      contagensPorProduto: Record<string, number>;
      descricao?: string;
      setoresSelecionados?: CategoriaProdutoVitrine[];
      produtoIdsIncluidos?: ReadonlyArray<string>;
    }): Promise<ResultadoOperacaoVitrine<RegistroInventarioDiario>> => {
      if (!perfilAtivo) {
        return { ok: false, erro: 'Sessão expirada. Faça login novamente.' };
      }
      if (!verificarConexaoAntesDeGravar()) {
        return { ok: false, erro: MENSAGEM_SEM_CONEXAO };
      }
      if (salvandoContagemLoteSyncRef.current) {
        return {
          ok: false,
          erro: 'Uma conferência em lote já está sendo sincronizada.',
        };
      }

      const atual = estadoRef.current;
      if (dataEhFutura(params.dataReferencia)) {
        const msgFutura =
          'A data da contagem não pode ser posterior a hoje. Escolha hoje ou uma data anterior.';
        notificar('erro', msgFutura);
        return { ok: false, erro: msgFutura };
      }

      const conjuntoIdsIncluidos =
        params.produtoIdsIncluidos && params.produtoIdsIncluidos.length > 0
          ? new Set(params.produtoIdsIncluidos)
          : null;
      const produtosAlvo = conjuntoIdsIncluidos
        ? atual.produtos.filter((p) => conjuntoIdsIncluidos.has(p.id))
        : atual.produtos;

      if (produtosAlvo.length === 0) {
        const msgVazio =
          'Selecione ao menos um setor com produtos para salvar a conferência.';
        notificar('alerta', msgVazio);
        return { ok: false, erro: msgVazio };
      }

      for (const p of produtosAlvo) {
        const bruto = params.contagensPorProduto[p.id];
        if (bruto !== undefined) {
          const validacaoItem = validarQuantidadeContagemVitrine(
            Math.round(bruto)
          );
          if (!validacaoItem.valido) {
            const msgItem = `${p.nome}: ${
              validacaoItem.erro ?? MENSAGEM_LIMITE_MAXIMO_CONTAGEM
            }`;
            notificar('erro', msgItem);
            return { ok: false, erro: msgItem };
          }
        }
      }

      const agoraRegistro = new Date();
      const dataContagemIso = normalizarDataReferenciaIso(
        params.dataReferencia,
        agoraRegistro
      );
      const sincronizarSaldoAoVivo = deveSincronizarSaldoAoVivoNaContagem(
        dataContagemIso,
        agoraRegistro
      );
      const criadoEmContagemIso = aplicarMarcadorTurnoEmTimestamp(
        comporTimestampDataContagemLocal(dataContagemIso, agoraRegistro),
        params.turno
      );
      const itensReconciliados = produtosAlvo.map((p) => {
        const fisico =
          params.contagensPorProduto[p.id] !== undefined
            ? Math.max(0, Math.round(params.contagensPorProduto[p.id]))
            : p.quantidadeAtual;
        const saldoBaseProduto = sincronizarSaldoAoVivo
          ? p.quantidadeAtual
          : obterSaldoAnteriorHistoricoProduto(
              ultimasConferenciasRef.current,
              p.id,
              criadoEmContagemIso
            ) ?? fisico;
        return reconciliarItemInventario(
          sincronizarSaldoAoVivo
            ? p
            : { ...p, quantidadeAtual: saldoBaseProduto },
          fisico
        );
      });

      salvandoContagemLoteSyncRef.current = true;
      setSalvandoContagemLote(true);
      if (sincronizarSaldoAoVivo) {
        for (const rec of itensReconciliados) {
          const prod = atual.produtos.find((p) => p.id === rec.produtoId);
          if (prod && rec.contagemFisica <= prod.estoqueMinimo) {
            registrarAlertaLocalRecente(prod.id);
          }
        }
      }
      try {
        const resultadoRpcLote = await registrarContagemLoteNoBanco({
          itens: itensReconciliados.map((rec) => ({
            produtoId: rec.produtoId,
            quantidade: rec.contagemFisica,
          })),
          criadoEm: criadoEmContagemIso,
          atualizarSaldo: sincronizarSaldoAoVivo,
        });

        const resultadosLote = resultadoRpcLote.rpcDisponivel
          ? resultadoRpcLote.conferencias.map((conferencia) => ({
              conferencia,
              saldoAoVivoAtualizado: sincronizarSaldoAoVivo,
            }))
          : await executarEmLotesConcorrentes(
              itensReconciliados,
              LIMITE_CONCORRENCIA_CONTAGEM_LOTE,
              (rec) => {
                const prod = atual.produtos.find((p) => p.id === rec.produtoId);
                if (!prod) return Promise.resolve(null);
                return registrarContagemDigitadaNoBanco({
                  produtoId: prod.id,
                  usuarioId: perfilAtivo.id,
                  quantidadeDigitada: rec.contagemFisica,
                  saldoAnterior: rec.saldoEsperado,
                  estoqueMinimo: prod.estoqueMinimo,
                  dataReferencia: dataContagemIso,
                  criadoEm: criadoEmContagemIso,
                  atualizarSaldoAoVivo: sincronizarSaldoAoVivo,
                });
              }
            );

        setFalhaRedePendente(false);
        const criadoEmBanco =
          resultadosLote.find((r) => r?.conferencia?.criado_em)?.conferencia
            .criado_em ?? criadoEmContagemIso;
        const horarioConclusao = formatarHoraBr(criadoEmBanco);

        const idsConferenciasSalvas = resultadosLote
          .map((r) => r?.conferencia?.id)
          .filter((id): id is string => Boolean(id));

        const descricaoLimpa = params.descricao?.trim() || undefined;
        const setoresLimpos =
          params.setoresSelecionados && params.setoresSelecionados.length > 0
            ? [...params.setoresSelecionados]
            : undefined;

        const registro: RegistroInventarioDiario = {
          id: `cnt-${Date.now()}`,
          dataReferencia: dataContagemIso,
          turno: params.turno,
          horarioConclusao,
          responsavel: perfilAtivo.nome,
          ...(descricaoLimpa ? { descricao: descricaoLimpa } : {}),
          ...(setoresLimpos ? { setoresSelecionados: setoresLimpos } : {}),
          itens: itensReconciliados,
          totalDivergenciaNegativa: 0,
          registradoEm: criadoEmBanco,
        };

        const primeiroIdConferencia =
          idsConferenciasSalvas[0] ?? registro.id;

        registrarReferenciaTurnoConhecida({
          id: primeiroIdConferencia,
          conferenciaIds: idsConferenciasSalvas,
          dataReferencia: dataContagemIso,
          turno: params.turno,
          horarioConclusao,
          registradoEm: criadoEmBanco,
          ...(descricaoLimpa ? { descricao: descricaoLimpa } : {}),
          ...(setoresLimpos ? { setoresSelecionados: setoresLimpos } : {}),
        });

        void notificarMudancaVitrineBroadcast({
          acao: 'contagem',
          dataReferencia: dataContagemIso,
          turno: params.turno,
          horarioConclusao,
          ...(descricaoLimpa ? { descricao: descricaoLimpa } : {}),
          registradoEm: criadoEmBanco,
        });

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
          turno: params.turno,
          ...(descricaoLimpa ? { descricao: descricaoLimpa } : {}),
          ...(setoresLimpos ? { setoresSelecionados: setoresLimpos } : {}),
          responsavelNome: perfilAtivo.nome,
          responsavelPapel: perfilAtivo.papel,
          totalItens: itensConferenciaOrdenados.length,
          itens: itensConferenciaOrdenados,
          resumoItens: itensConferenciaOrdenados
            .map((item) => `${item.produtoNome}: ${item.quantidadeDigitada}`)
            .join(' · '),
        };

        setRascunhoContagem({
          contagens: {},
          descricao: '',
          dataReferencia: dataLocalIso(),
          turno: params.turno,
        });

        setUltimasConferencias((prev) => {
          const idsNovos = new Set(idsConferenciasSalvas);
          const semDuplicados = prev.filter((c) => !idsNovos.has(c.id));
          return [conferenciaImediata, ...semDuplicados].sort(
            (a, b) =>
              new Date(b.criadoEm).getTime() - new Date(a.criadoEm).getTime()
          );
        });

        if (sincronizarSaldoAoVivo) {
          for (const rec of itensReconciliados) {
            saldosTempoRealRecentesRef.current.set(
              rec.produtoId,
              rec.contagemFisica
            );
          }
        }

        const agoraAtualizacaoIso = new Date().toISOString();

        setEstado((prev) => ({
          ...prev,
          produtos: aplicarContagemLoteEmProdutos(
            prev.produtos,
            itensReconciliados,
            dataContagemIso,
            agoraAtualizacaoIso,
            agoraRegistro
          ),
          inventarios: [registro, ...prev.inventarios].slice(0, 30),
        }));

        const itensSugeridosReposicao = sincronizarSaldoAoVivo
          ? identificarSugestoesReposicaoPosBalanco(
              atual.produtos,
              itensReconciliados
            )
          : [];
        const sugestaoPosBalanco =
          itensSugeridosReposicao.length > 0
            ? {
                turno: params.turno,
                horarioConclusao,
                itens: itensSugeridosReposicao,
              }
            : null;
        setSugestaoReposicaoPosBalanco(sugestaoPosBalanco);

        agendarSincronizacaoTempoReal();

        const rotuloDataSalva = sincronizarSaldoAoVivo
          ? `Hoje, ${formatarDataBr(dataContagemIso)}`
          : `${formatarDataBr(dataContagemIso)} · histórico salvo sem alterar saldo de hoje`;

        notificar(
          'sucesso',
          `Contagem sincronizada (${ROTULO_TURNO_CONFERENCIA[params.turno]} às ${horarioConclusao} · ${rotuloDataSalva} · ${
            itensReconciliados.length
          } ${
            itensReconciliados.length === 1 ? 'item salvo' : 'itens salvos'
          }).`
        );

        if (
          sugestaoPosBalanco &&
          obterStatusNotificacao() === 'granted'
        ) {
          const novosUrgentes = sugestaoPosBalanco.itens.filter(
            (item) => item.novaUrgencia
          ).length;
          dispararNotificacaoNativa(
            'Vitra · Reposição após balanço',
            `${sugestaoPosBalanco.itens.length} ${
              sugestaoPosBalanco.itens.length === 1 ? 'item precisa' : 'itens precisam'
            } de reposição${
              novosUrgentes > 0 ? ` · ${novosUrgentes} em urgência nova` : ''
            }.`,
            `vitra-pos-balanco-${primeiroIdConferencia}`
          );
        }

        return { ok: true, dados: registro };
      } catch (err) {
        if (ehErroDeRede(err)) {
          setFalhaRedePendente(true);
          return { ok: false, erro: MENSAGEM_SEM_CONEXAO };
        }
        const diag = diagnosticarErroSupabase(
          err,
          'Erro ao sincronizar conferência em lote com o Supabase'
        );
        if (diag.sessaoOuPermissaoInvalida) {
          void revalidarSessaoEAcessoUsuario();
        } else {
          void sincronizarVitrineDoBanco(false);
        }
        notificar('erro', diag.mensagemAmigavel);
        return { ok: false, erro: diag.mensagemAmigavel };
      } finally {
        salvandoContagemLoteSyncRef.current = false;
        setSalvandoContagemLote(false);
      }
    },
    [
      perfilAtivo,
      verificarConexaoAntesDeGravar,
      registrarAlertaLocalRecente,
      registrarReferenciaTurnoConhecida,
      agendarSincronizacaoTempoReal,
      notificar,
      sincronizarVitrineDoBanco,
      revalidarSessaoEAcessoUsuario,
    ]
  );

  const itensVitrine = useMemo(
    () => montarVisaoVitrine(estado.produtos),
    [estado.produtos]
  );

  // Limpa ou recalcula imediatamente qualquer aviso de alerta na tela quando o item
  // volta para status OK (abastecido) ou tem o saldo alterado via ação local ou Realtime.
  useEffect(() => {
    if (alertaTempoRealDestaqueId) {
      const itemDestacado = itensVitrine.find(
        (i) => i.id === alertaTempoRealDestaqueId
      );
      if (
        !itemDestacado ||
        (itemDestacado.status === 'abastecido' &&
          !itemDestacado.solicitacaoReposicaoAberta)
      ) {
        setAlertaTempoRealDestaqueId(null);
      }
    }

    if (!toast?.ehAlertaReposicao || !toast.produtoId) return;

    const itemAviso = itensVitrine.find((i) => i.id === toast.produtoId);
    if (
      !itemAviso ||
      (itemAviso.status !== 'critico' && !itemAviso.solicitacaoReposicaoAberta)
    ) {
      setToast(null);
      return;
    }

    const { titulo, corpo } = montarTextoNotificacaoAlerta(
      itemAviso,
      itemAviso.nivelAlertaAberto
    );
    const textoAtualizado = `${titulo} — ${corpo}`;
    if (textoAtualizado !== toast.texto) {
      setToast((atual) =>
        atual && atual.id === toast.id
          ? { ...atual, texto: textoAtualizado }
          : atual
      );
    }
  }, [itensVitrine, toast, alertaTempoRealDestaqueId]);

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

  // Fila única "Pedir para Repor" contendo todos os produtos pendentes
  const filaPedirCompra = alertasReposicao;

  const copiarListaReposicaoWhatsApp = useCallback(async (): Promise<boolean> => {
    const texto = gerarTextoListaWhatsApp(alertasReposicao, new Date());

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
  }, [alertasReposicao, notificar]);

  const enviarListaReposicaoWhatsApp = useCallback(async (): Promise<boolean> => {
    const agoraMs = Date.now();
    if (agoraMs - ultimoEnvioWhatsAppRef.current < 1500) {
      return true;
    }
    ultimoEnvioWhatsAppRef.current = agoraMs;
    ultimoEnvioWhatsAppTsRef.current = agoraMs;

    const texto = gerarTextoListaWhatsApp(alertasReposicao, new Date());
    const url = gerarUrlEnviarWhatsApp(texto);
    if (typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
    }

    try {
      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === 'function'
      ) {
        await navigator.clipboard.writeText(texto).catch(() => undefined);
      }
      notificar(
        'sucesso',
        'Abrindo pedido de reposição no WhatsApp (texto também copiado).'
      );
      return true;
    } catch {
      return copiarListaReposicaoWhatsApp();
    }
  }, [alertasReposicao, notificar, copiarListaReposicaoWhatsApp]);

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
      filaPedirCompra,
      ultimasConferencias,
      alertaTempoRealDestaqueId,
      focoDeepLinkItemAlerta,
      focoDeepLinkTurnoBalanco,
      rascunhoContagem,
      sugestaoReposicaoPosBalanco,
      toast,
      permissaoNotificacao,
      diagnosticoNotificacaoMobile,
      modalNotificacaoBloqueadaAberto,
      acessibilidadeVisual,
      ajustarTamanhoFonteGestao,
      alternarContrasteAcessibilidade,
      limparSugestaoReposicaoPosBalanco,
      atualizarRascunhoContagem,
      limparRascunhoContagem,
      consumirFocoDeepLinkItemAlerta,
      consumirFocoDeepLinkTurnoBalanco,
      focarItemPorDeepLink,
      autenticarComCredenciais,
      definirSessaoAutenticada,
      logout,
      selecionarAba,
      ativarAlertasCelular,
      enviarNotificacaoTesteItemFalta,
      enviarNotificacaoTesteLembreteContagem,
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
      enviarListaReposicaoWhatsApp,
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
      filaPedirCompra,
      ultimasConferencias,
      alertaTempoRealDestaqueId,
      focoDeepLinkItemAlerta,
      focoDeepLinkTurnoBalanco,
      rascunhoContagem,
      sugestaoReposicaoPosBalanco,
      toast,
      permissaoNotificacao,
      diagnosticoNotificacaoMobile,
      modalNotificacaoBloqueadaAberto,
      acessibilidadeVisual,
      ajustarTamanhoFonteGestao,
      alternarContrasteAcessibilidade,
      limparSugestaoReposicaoPosBalanco,
      atualizarRascunhoContagem,
      limparRascunhoContagem,
      consumirFocoDeepLinkItemAlerta,
      consumirFocoDeepLinkTurnoBalanco,
      focarItemPorDeepLink,
      autenticarComCredenciais,
      definirSessaoAutenticada,
      logout,
      selecionarAba,
      ativarAlertasCelular,
      enviarNotificacaoTesteItemFalta,
      enviarNotificacaoTesteLembreteContagem,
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
      enviarListaReposicaoWhatsApp,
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
