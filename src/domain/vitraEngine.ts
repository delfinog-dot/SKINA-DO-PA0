import type {
  BasePesoReferenciaPaes,
  CategoriaProdutoVitrine,
  ItemReconciliacaoInventario,
  ItemSugestaoReposicaoPosBalanco,
  ItemVitrineView,
  MovimentacaoVitrine,
  PapelUsuario,
  ProdutoSkina,
  RegistroInventarioDiario,
  StatusVitrine,
  TipoAcaoReposicao,
  TurnoConferencia,
  UnidadeVitrine,
} from '../types/bakery.ts';
import type {
  CategoriaProdutoDb,
  NivelAlertaDb,
  OrigemProdutoDb,
  UnidadeControleDb,
} from '../types/database.ts';
import {
  comporTimestampDataContagemLocal,
  dataEhRetroativa,
  dataLocalIso,
  diaLocalDeIso,
  formatarDataBr,
  formatarDataHoraBr,
  formatarHoraBr,
  formatarRotuloGrupoDataBr,
  inicioSemanaLocalIso,
  inicioUltimoMesLocalIso,
  normalizarDataReferenciaIso,
} from '../utils/dataLocal.ts';

export const LIMITE_MAXIMO_QUANTIDADE_VITRINE = 120;

export const MAX_DIGITOS_QUANTIDADE_VITRINE = 3;

export const MENSAGEM_LIMITE_MAXIMO_CONTAGEM = `A quantidade máxima permitida é ${LIMITE_MAXIMO_QUANTIDADE_VITRINE}.`;

export const MENSAGEM_LIMITE_MAXIMO_REPOSICAO = `A quantidade máxima por reposição é ${LIMITE_MAXIMO_QUANTIDADE_VITRINE}.`;

export const PADRAO_LOJA_CAPACIDADE_BANDEJA_PAES = 25;

export const PADRAO_LOJA_PESO_UNIDADE_PAES_KG = 0.05;

export const MENSAGEM_PESO_REFERENCIA_INVALIDO =
  'Informe um peso de referência válido em kg (maior que 0 e até 50 kg, ex.: 0,05 ou 0,50).';

export interface ItemCatalogoSetorVitrine {
  id: CategoriaProdutoVitrine;
  rotuloFiltro: string;
  rotuloModal: string;
  rotuloCurto: string;
  origemPadrao: OrigemProdutoDb;
  giroDescricao: string;
  validadeReferenciaDias: number;
  giroDiario: boolean;
}

export const CATALOGO_SETORES_VITRINE: readonly ItemCatalogoSetorVitrine[] = [
  {
    id: 'forno',
    rotuloFiltro: 'Panificação / Cesto',
    rotuloModal: 'Pães / Padaria',
    rotuloCurto: 'Pães',
    origemPadrao: 'producao_propria',
    giroDescricao: 'Giro diário (bdj/un/kg)',
    validadeReferenciaDias: 1,
    giroDiario: true,
  },
  {
    id: 'salgados',
    rotuloFiltro: 'Estufa Quente',
    rotuloModal: 'Salgados',
    rotuloCurto: 'Salgados',
    origemPadrao: 'terceirizado',
    giroDescricao: 'Giro diário · Terceirizado',
    validadeReferenciaDias: 1,
    giroDiario: true,
  },
  {
    id: 'tapioca_lanches',
    rotuloFiltro: 'Lanches',
    rotuloModal: 'Lanches',
    rotuloCurto: 'Lanches',
    origemPadrao: 'producao_propria',
    giroDescricao: 'Preparo diário · Produção própria',
    validadeReferenciaDias: 1,
    giroDiario: true,
  },
  {
    id: 'confeitaria',
    rotuloFiltro: 'Confeitaria / Vitrine Fria',
    rotuloModal: 'Doces / Bolos',
    rotuloCurto: 'Bolos / Doces',
    origemPadrao: 'producao_propria',
    giroDescricao: 'Validade ~5 dias · Produção própria',
    validadeReferenciaDias: 5,
    giroDiario: false,
  },
  {
    id: 'frios',
    rotuloFiltro: 'Frios / Revenda',
    rotuloModal: 'Frios / Revenda',
    rotuloCurto: 'Frios',
    origemPadrao: 'revenda',
    giroDescricao: 'Revenda · Refrigerados',
    validadeReferenciaDias: 15,
    giroDiario: false,
  },
  {
    id: 'bebidas',
    rotuloFiltro: 'Geladeira / Bebidas',
    rotuloModal: 'Bebidas / Revenda',
    rotuloCurto: 'Bebidas / Freezer',
    origemPadrao: 'revenda',
    giroDescricao: 'Revenda · Geladeira e Freezer',
    validadeReferenciaDias: 90,
    giroDiario: false,
  },
  {
    id: 'subprodutos',
    rotuloFiltro: 'Outros',
    rotuloModal: 'Outros',
    rotuloCurto: 'Outros',
    origemPadrao: 'producao_propria',
    giroDescricao: 'Itens complementares',
    validadeReferenciaDias: 7,
    giroDiario: false,
  },
] as const;

export const ROTULO_CURTO_SETOR_VITRINE: Record<
  CategoriaProdutoVitrine,
  string
> = {
  forno: 'Pães',
  salgados: 'Salgados',
  tapioca_lanches: 'Lanches',
  confeitaria: 'Bolos / Doces',
  frios: 'Frios',
  bebidas: 'Bebidas / Freezer',
  subprodutos: 'Outros',
};

export const ROTULO_SETOR_VITRINE: Record<CategoriaProdutoVitrine, string> = {
  forno: 'Panificação / Cesto',
  salgados: 'Estufa Quente',
  tapioca_lanches: 'Lanches',
  confeitaria: 'Confeitaria / Vitrine Fria',
  frios: 'Frios / Revenda',
  bebidas: 'Geladeira / Bebidas',
  subprodutos: 'Outros',
};

// ============================================================================
// 1. CLASSIFICAÇÃO DE STATUS E NÍVEL DE ALERTA DA VITRINE
// ============================================================================

export function classificarStatusVitrine(
  quantidadeAtual: number,
  estoqueMinimo: number,
  estoqueIdeal: number
): StatusVitrine {
  if (quantidadeAtual <= estoqueMinimo) return 'critico';
  const faixaAtencao =
    estoqueMinimo + Math.ceil((estoqueIdeal - estoqueMinimo) * 0.35);
  if (quantidadeAtual <= faixaAtencao) return 'atencao';
  return 'abastecido';
}

/**
 * Calcula o nível do alerta persistido em public.alertas_reposicao:
 * - saldo === 0 -> 'critico'
 * - 0 < saldo <= estoqueMinimo -> 'atencao'
 * - saldo > estoqueMinimo -> null (sem alerta aberto por saldo)
 */
export function calcularNivelAlertaReposicao(
  quantidadeDigitada: number,
  estoqueMinimo: number
): NivelAlertaDb | null {
  const qtd = Math.max(0, Math.round(quantidadeDigitada));
  if (qtd > estoqueMinimo) return null;
  return qtd === 0 ? 'critico' : 'atencao';
}

/**
 * Classifica o fluxo operacional unificado de reposição do produto:
 * todos os produtos em alerta (produção própria, terceirizado e revenda)
 * entram juntos na fila única "Pedir para Repor".
 */
export function classificarTipoReposicao(
  _produto: Pick<
    ProdutoSkina,
    'origem' | 'categoria' | 'quantidadeAtual' | 'nivelAlertaAberto'
  >
): TipoAcaoReposicao {
  return 'pedir_compra';
}

export const ROTULO_PEDIDO_MANUAL_BALCAO = 'Pedido manual do balcão';

export interface SugestaoAlertaReposicao {
  pedidoManualSemFaltante: boolean;
  quantidadeFaltante: number | null;
  quantidadeParaConfirmar: number;
  rotuloAcao: string;
}

/**
 * Calcula a sugestão exibida para um item em "Pedir para Repor".
 * Quando o saldo atual já estiver igual ou acima da meta (ou mínimo sem déficit),
 * não força "+1" artificial e retorna "Pedido manual do balcão".
 */
export function descreverSugestaoAlertaReposicao(
  item: Pick<
    ProdutoSkina,
    | 'quantidadeAtual'
    | 'estoqueMinimo'
    | 'estoqueIdeal'
    | 'unidade'
    | 'loteReposicaoPadrao'
    | 'origem'
    | 'categoria'
    | 'nivelAlertaAberto'
  > & {
    tipoAcaoReposicao?: TipoAcaoReposicao;
  }
): SugestaoAlertaReposicao {
  const saldo = Math.max(0, Math.round(item.quantidadeAtual));
  const ideal = Math.max(1, Math.round(item.estoqueIdeal));
  const faltante = ideal - saldo;

  if (faltante <= 0) {
    return {
      pedidoManualSemFaltante: true,
      quantidadeFaltante: null,
      quantidadeParaConfirmar: Math.max(
        1,
        Math.round(item.loteReposicaoPadrao || 1)
      ),
      rotuloAcao: ROTULO_PEDIDO_MANUAL_BALCAO,
    };
  }

  return {
    pedidoManualSemFaltante: false,
    quantidadeFaltante: faltante,
    quantidadeParaConfirmar: faltante,
    rotuloAcao: `Pedir: +${faltante} ${item.unidade}`,
  };
}

export interface ItemNotificacaoAlertaInput {
  id?: string;
  nome: string;
  categoria: CategoriaProdutoVitrine;
  origem?: ProdutoSkina['origem'];
  unidade: ProdutoSkina['unidade'];
  quantidadeAtual?: number;
  saldo?: number;
  estoqueMinimo: number;
  estoqueIdeal: number;
  loteReposicaoPadrao?: number;
  nivelAlertaAberto?: NivelAlertaDb | null;
  tipoAcaoReposicao?: TipoAcaoReposicao;
  sugestaoReposicao?: number;
  setorLabel?: string;
}

export interface TextoNotificacaoAlerta {
  titulo: string;
  corpo: string;
}

/**
 * Monta título e corpo acionáveis para notificações de alerta da vitrine
 * na fila unificada "Pedir para Repor", sem nenhum valor financeiro.
 */
export function montarTextoNotificacaoAlerta(
  item: ItemNotificacaoAlertaInput,
  nivel?: NivelAlertaDb | null
): TextoNotificacaoAlerta {
  const saldo = Math.max(
    0,
    Math.round(item.saldo ?? item.quantidadeAtual ?? 0)
  );
  const estoqueMinimo = Math.max(0, Math.round(item.estoqueMinimo));
  const estoqueIdeal = Math.max(1, Math.round(item.estoqueIdeal));

  const nivelEfetivo: NivelAlertaDb =
    nivel ?? item.nivelAlertaAberto ?? (saldo === 0 ? 'critico' : 'atencao');

  const faltanteParaMeta = estoqueIdeal - saldo;
  const sugestaoExplicita =
    item.sugestaoReposicao !== undefined
      ? Math.max(1, Math.round(item.sugestaoReposicao))
      : faltanteParaMeta > 0
      ? faltanteParaMeta
      : null;

  const setorLabel =
    item.setorLabel?.trim() || ROTULO_SETOR_VITRINE[item.categoria];

  const urgente = saldo === 0 || nivelEfetivo === 'critico';
  const titulo = urgente
    ? `Urgente · Pedir para Repor · ${item.nome}`
    : `Pedir para Repor · ${item.nome}`;
  const acaoTexto =
    sugestaoExplicita !== null
      ? `Pedir +${sugestaoExplicita} ${item.unidade}`
      : ROTULO_PEDIDO_MANUAL_BALCAO;
  const corpo = `Restam ${saldo} ${item.unidade} (mín: ${estoqueMinimo} ${item.unidade} | meta: ${estoqueIdeal} ${item.unidade}) · ${acaoTexto} · ${setorLabel}`;
  return { titulo, corpo };
}

/**
 * Gera texto limpo para WhatsApp contendo apenas quantidades operacionais (zero dados financeiros).
 */
export function gerarTextoListaWhatsApp(
  itens: ReadonlyArray<
    Pick<ProdutoSkina, 'nome' | 'quantidadeAtual' | 'estoqueIdeal' | 'unidade'>
  >,
  dataReferencia: Date | string = new Date()
): string {
  let dataFormatada: string;

  if (dataReferencia instanceof Date) {
    dataFormatada = formatarDataHoraBr(dataReferencia);
  } else if (/^\d{2}\/\d{2}\/\d{4}\s+às\s+\d{2}:\d{2}$/.test(dataReferencia)) {
    dataFormatada = dataReferencia;
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(dataReferencia)) {
    const agoraHora = formatarDataHoraBr(new Date()).split(' às ')[1] ?? '00:00';
    dataFormatada = `${formatarDataBr(dataReferencia)} às ${agoraHora}`;
  } else {
    dataFormatada = formatarDataHoraBr(dataReferencia);
  }

  const cabecalho = [
    'Vitra | Skina do Pão — Lista de Reposição',
    `Data: ${dataFormatada}`,
  ].join('\n');

  if (itens.length === 0) {
    return `${cabecalho}\n\nNenhum item pendente para pedir no momento.`;
  }

  const linhasItens = itens.map((item) => {
    const qtdAtual = Math.max(0, Math.round(item.quantidadeAtual));
    const metaIdeal = Math.max(1, Math.round(item.estoqueIdeal));
    const faltante = metaIdeal - qtdAtual;
    if (faltante <= 0) {
      return `${item.nome}: ${ROTULO_PEDIDO_MANUAL_BALCAO.toLowerCase()} (atual: ${qtdAtual} ${item.unidade} | meta: ${metaIdeal} ${item.unidade})`;
    }
    return `${item.nome}: pedir ${faltante} ${item.unidade} (atual: ${qtdAtual} ${item.unidade} | meta: ${metaIdeal} ${item.unidade})`;
  });

  return `${cabecalho}\n\n${linhasItens.join('\n\n')}`;
}

/**
 * Status visual do item na vitrine.
 * - Crítico: exclusivamente ruptura real/iminente (saldo === 0 ou saldo <= mínimo).
 * - Atenção: saldo acima do mínimo, mas em faixa de atenção, com alerta aberto
 *   (inclui pedido manual do balcão e "sem reserva") ou nível de alerta persistido.
 * - Abastecido: demais casos.
 */
export function classificarStatusItemVitrine(
  p: Pick<
    ProdutoSkina,
    | 'quantidadeAtual'
    | 'estoqueMinimo'
    | 'solicitacaoReposicaoAberta'
    | 'nivelAlertaAberto'
  >,
  statusPorSaldo: StatusVitrine
): StatusVitrine {
  if (p.quantidadeAtual <= 0 || p.quantidadeAtual <= p.estoqueMinimo) {
    return 'critico';
  }
  if (statusPorSaldo === 'atencao') return 'atencao';
  if (p.solicitacaoReposicaoAberta || p.nivelAlertaAberto) return 'atencao';
  return statusPorSaldo;
}

export function identificarSugestoesReposicaoPosBalanco(
  produtos: ReadonlyArray<ProdutoSkina>,
  itensConferidos: ReadonlyArray<
    Pick<ItemReconciliacaoInventario, 'produtoId' | 'contagemFisica'>
  >
): ItemSugestaoReposicaoPosBalanco[] {
  const produtosPorId = new Map(produtos.map((produto) => [produto.id, produto]));
  const sugestoes: ItemSugestaoReposicaoPosBalanco[] = [];

  const nivelUrgencia = (
    estado: EstadoBotaoSolicitarReposicao
  ): number => {
    if (!estado.visivel || estado.faixaEstoque === 'ok') return 0;
    if (estado.zerado) return 3;
    return estado.faixaEstoque === 'critico' ? 2 : 1;
  };

  for (const item of itensConferidos) {
    const produto = produtosPorId.get(item.produtoId);
    if (!produto) continue;

    const estadoAtual = obterEstadoBotaoSolicitarReposicao(produto);
    const estadoConferido = obterEstadoBotaoSolicitarReposicao({
      quantidadeAtual: item.contagemFisica,
      estoqueMinimo: produto.estoqueMinimo,
      estoqueIdeal: produto.estoqueIdeal,
      solicitacaoReposicaoAberta: produto.solicitacaoReposicaoAberta,
      nivelAlertaAberto: produto.nivelAlertaAberto,
    });
    if (!estadoConferido.visivel || estadoConferido.faixaEstoque === 'ok') {
      continue;
    }

    sugestoes.push({
      produtoId: produto.id,
      produtoNome: produto.nome,
      faixa: estadoConferido.zerado
        ? 'zerado'
        : estadoConferido.faixaEstoque,
      novaUrgencia:
        nivelUrgencia(estadoConferido) > nivelUrgencia(estadoAtual),
    });
  }

  return sugestoes.sort((a, b) => {
    const prioridade = { zerado: 0, critico: 1, atencao: 2 };
    return (
      Number(b.novaUrgencia) - Number(a.novaUrgencia) ||
      prioridade[a.faixa] - prioridade[b.faixa] ||
      a.produtoNome.localeCompare(b.produtoNome, 'pt-BR')
    );
  });
}

export type FaixaEstoqueBotaoSolicitar = 'ok' | 'atencao' | 'critico';

export type VarianteVisualBotaoSolicitar =
  | 'oculto'
  | 'discreto'
  | 'alta_prioridade';

export interface EstadoBotaoSolicitarReposicao {
  faixaEstoque: FaixaEstoqueBotaoSolicitar;
  visivel: boolean;
  variante: VarianteVisualBotaoSolicitar;
  alertaAtivo: boolean;
  zerado: boolean;
  nivelSolicitacao: NivelAlertaDb;
  rotulo: string;
}

export interface EntradaBotaoSolicitarReposicao {
  quantidadeAtual?: number;
  saldoAtual?: number;
  estoqueMinimo: number;
  estoqueIdeal: number;
  solicitacaoReposicaoAberta?: boolean;
  nivelAlertaAberto?: NivelAlertaDb | null;
}

/**
 * Determina a visibilidade, a faixa de estoque e o destaque visual do botão
 * "Solicitar reposição" nos cards da Vitrine:
 * - OK (saldoAtual >= estoqueIdeal): oculto, exceto quando já existir alerta ativo pendente;
 * - Atenção (estoqueMinimo < saldoAtual < estoqueIdeal): visível com visual discreto/secundário (âmbar/caramelo);
 * - Crítico (saldoAtual <= estoqueMinimo) ou Zerado (saldoAtual === 0): visível com destaque chamativo de alta prioridade.
 */
export function obterEstadoBotaoSolicitarReposicao(
  item: EntradaBotaoSolicitarReposicao
): EstadoBotaoSolicitarReposicao {
  const saldoBruto = item.saldoAtual ?? item.quantidadeAtual ?? 0;
  const saldo = Math.max(0, Math.round(saldoBruto));
  const minimo = Math.max(0, Math.round(item.estoqueMinimo));
  const ideal = Math.max(1, Math.round(item.estoqueIdeal));
  const alertaAtivo = Boolean(
    item.solicitacaoReposicaoAberta || item.nivelAlertaAberto
  );
  const zerado = saldo === 0;
  const ehCriticoOuZerado = zerado || saldo <= minimo;
  const nivelSolicitacao: NivelAlertaDb = ehCriticoOuZerado
    ? 'critico'
    : 'atencao';

  if (ehCriticoOuZerado) {
    return {
      faixaEstoque: 'critico',
      visivel: true,
      variante: 'alta_prioridade',
      alertaAtivo,
      zerado,
      nivelSolicitacao,
      rotulo: 'Solicitar reposição',
    };
  }

  if (saldo < ideal) {
    return {
      faixaEstoque: 'atencao',
      visivel: true,
      variante: 'discreto',
      alertaAtivo,
      zerado: false,
      nivelSolicitacao,
      rotulo: alertaAtivo ? 'Reposição solicitada' : 'Solicitar reposição',
    };
  }

  if (alertaAtivo) {
    return {
      faixaEstoque: 'ok',
      visivel: true,
      variante: 'discreto',
      alertaAtivo: true,
      zerado: false,
      nivelSolicitacao,
      rotulo: 'Reposição solicitada',
    };
  }

  return {
    faixaEstoque: 'ok',
    visivel: false,
    variante: 'oculto',
    alertaAtivo: false,
    zerado: false,
    nivelSolicitacao,
    rotulo: 'Solicitar reposição',
  };
}

/**
 * Gera mensagem clara de confirmação ao clicar em "Solicitar reposição" em qualquer estado
 * (Zerado, Crítico ou Atenção), respeitando se é reposição interna (produção própria)
 * ou pedido de compra / fornecedor terceirizado.
 */
export function descreverConfirmacaoSolicitacaoReposicao(
  item: Pick<
    ProdutoSkina,
    | 'nome'
    | 'categoria'
    | 'origem'
    | 'unidade'
    | 'quantidadeAtual'
    | 'estoqueMinimo'
    | 'estoqueIdeal'
    | 'loteReposicaoPadrao'
  >,
  nivel?: NivelAlertaDb | null
): string {
  const origemEfetiva = item.origem ?? obterOrigemPadraoPorSetor(item.categoria);
  const sugestao = descreverSugestaoAlertaReposicao(item);
  const saldo = Math.max(0, Math.round(item.quantidadeAtual));
  const rotuloEstado =
    saldo === 0
      ? 'Zerado'
      : saldo <= item.estoqueMinimo || nivel === 'critico'
      ? 'Crítico'
      : 'Atenção';

  const rotuloFluxo =
    origemEfetiva === 'producao_propria'
      ? 'reposição interna (Produção Própria)'
      : origemEfetiva === 'terceirizado'
      ? 'pedido ao fornecedor (Terceirizado)'
      : 'pedido de compra (Revenda)';

  const acaoQtd = sugestao.pedidoManualSemFaltante
    ? `+${sugestao.quantidadeParaConfirmar} ${item.unidade}`
    : `+${sugestao.quantidadeFaltante} ${item.unidade}`;

  return `Reposição solicitada (${rotuloEstado}): ${item.nome} · ${rotuloFluxo} · ${acaoQtd} na fila Pedir para Repor.`;
}

export interface ValidacaoParametrosEstoque {
  valido: boolean;
  erro?: string;
}

export const MENSAGEM_MINIMO_MENOR_QUE_META =
  'O estoque mínimo deve ser menor que a meta ideal';

export const MENSAGEM_CAPACIDADE_BANDEJA_INVALIDA =
  'A capacidade da bandeja deve ser um número inteiro maior ou igual a 1.';

export type SetorProdutoVitrine = CategoriaProdutoVitrine | CategoriaProdutoDb;

export const ROTULO_ORIGEM_PRODUTO: Record<OrigemProdutoDb, string> = {
  producao_propria: 'Produção Própria',
  terceirizado: 'Terceirizado',
  revenda: 'Revenda',
};

export const PREFIXO_CODIGO_SETOR_LEGADO: Partial<
  Record<CategoriaProdutoVitrine, string>
> = {
  tapioca_lanches: 'LAN-',
  frios: 'FRI-',
  subprodutos: 'OUT-',
};

const REGEX_PREFIXO_SETOR_LEGADO = /^(?:LAN-|FRI-|OUT-)/i;

/**
 * Codifica de forma reversível o sub-setor no codigo_referencia apenas como fallback
 * para bancos legados onde public.produtos.categoria ainda só aceita 'outros'.
 */
export function codificarCodigoReferenciaSetorLegado(
  codigoPdv: string,
  categoria: CategoriaProdutoVitrine,
  sufixoGerado?: string
): string {
  const limpo = codigoPdv.trim().replace(REGEX_PREFIXO_SETOR_LEGADO, '');
  const prefixo = PREFIXO_CODIGO_SETOR_LEGADO[categoria] ?? '';
  if (limpo) {
    return `${prefixo}${limpo}`;
  }
  const baseGerada =
    sufixoGerado ?? `VIT-${Date.now().toString(36).toUpperCase()}`;
  return prefixo ? `${prefixo}${baseGerada}` : baseGerada;
}

/**
 * Remove prefixo interno de sub-setor ao exibir o código PDV na UI, a menos que seja código automático.
 */
export function decodificarCodigoPdvParaExibicao(
  codigoReferencia?: string | null
): string {
  const bruto = (codigoReferencia ?? '').trim();
  if (!bruto) return '';
  const match = bruto.match(/^(LAN-|FRI-|OUT-)(.+)$/i);
  if (!match) return bruto;
  const resto = match[2] ?? '';
  if (/^(?:VIT-|AUTO-)/i.test(resto)) {
    return bruto;
  }
  return resto;
}

/**
 * Mapeia categoria da UI para a coluna public.produtos.categoria (1:1 para os 7 setores).
 */
export function mapearCategoriaUiParaDb(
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
    case 'tapioca_lanches':
      return 'tapioca_lanches';
    case 'frios':
      return 'frios';
    default:
      return 'outros';
  }
}

/**
 * Mapeia public.produtos.categoria de volta para o setor da UI preservando 100% de
 * fidelidade após reload, troca de perfil (Gestão <-> Balcão) ou sincronização em outro aparelho.
 */
export function mapearCategoriaDbParaUi(
  categoria: CategoriaProdutoDb,
  origem?: OrigemProdutoDb,
  nome?: string,
  codigoReferencia?: string,
  categoriaLocalSalva?: CategoriaProdutoVitrine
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
    case 'tapioca_lanches':
      return 'tapioca_lanches';
    case 'frios':
      return 'frios';
    default: {
      const cod = (codigoReferencia ?? '').trim().toUpperCase();
      if (cod.startsWith('LAN-')) return 'tapioca_lanches';
      if (cod.startsWith('FRI-')) return 'frios';
      if (cod.startsWith('OUT-')) return 'subprodutos';

      if (
        categoriaLocalSalva === 'tapioca_lanches' ||
        categoriaLocalSalva === 'frios' ||
        categoriaLocalSalva === 'subprodutos'
      ) {
        return categoriaLocalSalva;
      }
      const nomeLimpo = (nome ?? '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      if (
        origem === 'revenda' &&
        (nomeLimpo.includes('queijo') ||
          nomeLimpo.includes('presunto') ||
          nomeLimpo.includes('mussarela') ||
          nomeLimpo.includes('mortadela') ||
          nomeLimpo.includes('manteiga') ||
          nomeLimpo.includes('requeijao'))
      ) {
        return 'frios';
      }
      if (
        nomeLimpo.includes('tapioca') ||
        nomeLimpo.includes('misto') ||
        nomeLimpo.includes('lanche') ||
        nomeLimpo.includes('sanduiche') ||
        nomeLimpo.includes('bauru') ||
        nomeLimpo.includes('hamburguer')
      ) {
        return 'tapioca_lanches';
      }
      return 'subprodutos';
    }
  }
}

/**
 * Traduz códigos de erro HTTP/PostgREST/PostgreSQL (401, 403, 42501, PGRST301, 23505, etc.)
 * em mensagens operacionais claras em português e indica se exige revalidação de sessão/perfil.
 */
export interface DiagnosticoErroSupabase {
  mensagemAmigavel: string;
  sessaoOuPermissaoInvalida: boolean;
}

export function diagnosticarErroSupabase(
  erro: unknown,
  contextoPadrao: string = 'Não foi possível concluir a operação no banco.'
): DiagnosticoErroSupabase {
  if (erro instanceof Error && 'sessaoOuPermissaoInvalida' in erro) {
    return {
      mensagemAmigavel: erro.message,
      sessaoOuPermissaoInvalida: Boolean(
        (erro as Error & { sessaoOuPermissaoInvalida?: boolean })
          .sessaoOuPermissaoInvalida
      ),
    };
  }

  const obj =
    typeof erro === 'object' && erro !== null
      ? (erro as {
          code?: string;
          status?: number;
          message?: string;
          details?: string;
        })
      : null;

  const codigo = String(obj?.code ?? '').toUpperCase();
  const status = typeof obj?.status === 'number' ? obj.status : undefined;
  const msgOriginal =
    obj?.message ?? (erro instanceof Error ? erro.message : String(erro ?? ''));
  const msgLower = msgOriginal.toLowerCase();

  if (
    status === 401 ||
    codigo === 'PGRST301' ||
    codigo === 'PGRST302' ||
    msgLower.includes('jwt expired') ||
    msgLower.includes('invalid jwt') ||
    msgLower.includes('auth session missing')
  ) {
    return {
      mensagemAmigavel:
        'Sua sessão expirou ou foi encerrada. Faça login novamente para continuar.',
      sessaoOuPermissaoInvalida: true,
    };
  }

  if (
    status === 403 ||
    codigo === '42501' ||
    msgLower.includes('row-level security') ||
    msgLower.includes('permission denied') ||
    msgLower.includes('insufficient_privilege')
  ) {
    return {
      mensagemAmigavel:
        'Acesso negado para esta ação. Verifique se seu perfil continua ativo ou possui permissão de Gestão.',
      sessaoOuPermissaoInvalida: true,
    };
  }

  if (
    codigo === '23505' ||
    status === 409 ||
    msgLower.includes('duplicate key value')
  ) {
    if (msgLower.includes('codigo_referencia')) {
      return {
        mensagemAmigavel:
          'Já existe outro produto cadastrado na vitrine com este código de referência.',
        sessaoOuPermissaoInvalida: false,
      };
    }
    return {
      mensagemAmigavel:
        'Conflito de atualização simultânea detectado. Sincronizando dados mais recentes.',
      sessaoOuPermissaoInvalida: false,
    };
  }

  if (codigo === '23514' || msgLower.includes('check constraint')) {
    return {
      mensagemAmigavel:
        `Os dados informados violam as regras de limite ou formato da vitrine (0 a ${LIMITE_MAXIMO_QUANTIDADE_VITRINE}).`,
      sessaoOuPermissaoInvalida: false,
    };
  }

  return {
    mensagemAmigavel: msgOriginal ? `${contextoPadrao}: ${msgOriginal}` : contextoPadrao,
    sessaoOuPermissaoInvalida: false,
  };
}

export function criarErroOperacionalSupabase(
  erro: unknown,
  contextoPadrao: string
): Error {
  const diag = diagnosticarErroSupabase(erro, contextoPadrao);
  const instancia = new Error(diag.mensagemAmigavel) as Error & {
    sessaoOuPermissaoInvalida?: boolean;
  };
  instancia.sessaoOuPermissaoInvalida = diag.sessaoOuPermissaoInvalida;
  return instancia;
}

/**
 * Sincroniza automaticamente a origem operacional a partir do setor escolhido:
 * - Salgados -> 'terceirizado'
 * - Bebidas / Frios -> 'revenda'
 * - Pães/Padaria, Doces/Bolos e demais setores -> 'producao_propria'
 */
export function obterOrigemPadraoPorSetor(
  setor: SetorProdutoVitrine
): OrigemProdutoDb {
  if (setor === 'salgados' || setor === 'salgados_terceirizados') {
    return 'terceirizado';
  }
  if (setor === 'bebidas' || setor === 'frios') {
    return 'revenda';
  }
  return 'producao_propria';
}

/**
 * Regra explícita de domínio: Bandeja (bdj), Cap. bandeja e conversão em quilograma (kg)
 * são exclusivos para produtos do setor de Pães / Padaria ('forno' | 'panificacao') com
 * origem em Produção Própria ('producao_propria').
 */
export function permiteBandejaProducaoPaes(
  setor?: SetorProdutoVitrine | null,
  origem?: OrigemProdutoDb | null
): boolean {
  return (
    (setor === 'forno' || setor === 'panificacao') &&
    origem === 'producao_propria'
  );
}

/**
 * Alias semântico explícito: somente o setor de Pães permite conversão e exibição em kg.
 */
export function permiteConversaoKgPaes(
  setor?: SetorProdutoVitrine | null,
  origem?: OrigemProdutoDb | null
): boolean {
  return permiteBandejaProducaoPaes(setor, origem);
}

/**
 * Retorna as opções de unidade liberadas para o produto conforme setor e origem:
 * - Setor de Pães (produção própria): ['un', 'bdj', 'kg']
 * - Demais setores (Salgados, Lanches, Bolos/Doces, Frios, Bebidas, Outros): ['un']
 */
export function obterUnidadesPermitidasProduto(
  setor?: SetorProdutoVitrine | null,
  origem?: OrigemProdutoDb | null
): readonly UnidadeVitrine[] {
  return permiteBandejaProducaoPaes(setor, origem)
    ? ['un', 'bdj', 'kg']
    : ['un'];
}

export interface ConfiguracaoBandejaNormalizada {
  valido: boolean;
  erro?: string;
  permiteBandeja: boolean;
  unidade: UnidadeVitrine;
  unidadeControleDb: UnidadeControleDb;
  capacidadeBandeja: number | null;
}

/**
 * Normaliza e valida Unidade e Cap. bandeja para cadastro/edição:
 * - Se permiteBandejaProducaoPaes(setor, origem) === false:
 *   converte unidade para 'un' ('unidade') e limpa capacidadeBandeja para null;
 * - Se permiteBandejaProducaoPaes(setor, origem) === true:
 *   permite 'un' ou 'bdj' e aceita capacidadeBandeja opcional (null/vazio ou inteiro >= 1).
 */
export function normalizarConfiguracaoBandejaProduto(params: {
  setor: SetorProdutoVitrine;
  origem: OrigemProdutoDb;
  unidade?: UnidadeVitrine | UnidadeControleDb | null;
  capacidadeBandeja?: number | string | null;
}): ConfiguracaoBandejaNormalizada {
  const permiteBandeja = permiteBandejaProducaoPaes(
    params.setor,
    params.origem
  );

  if (!permiteBandeja) {
    return {
      valido: true,
      permiteBandeja: false,
      unidade: 'un',
      unidadeControleDb: 'unidade',
      capacidadeBandeja: null,
    };
  }

  const querBandeja =
    params.unidade === 'bdj' || params.unidade === 'bandeja';
  const querKg = params.unidade === 'kg';
  const unidade: UnidadeVitrine = querBandeja
    ? 'bdj'
    : querKg
    ? 'kg'
    : 'un';
  const unidadeControleDb: UnidadeControleDb = querBandeja
    ? 'bandeja'
    : querKg
    ? 'kg'
    : 'unidade';

  const bruto = params.capacidadeBandeja;
  if (
    bruto === null ||
    bruto === undefined ||
    (typeof bruto === 'string' && bruto.trim() === '')
  ) {
    return {
      valido: true,
      permiteBandeja: true,
      unidade,
      unidadeControleDb,
      capacidadeBandeja: null,
    };
  }

  if (typeof bruto === 'string') {
    const limpoCap = bruto.trim();
    if (!/^-?\d+$/.test(limpoCap)) {
      return {
        valido: false,
        erro: MENSAGEM_CAPACIDADE_BANDEJA_INVALIDA,
        permiteBandeja: true,
        unidade,
        unidadeControleDb,
        capacidadeBandeja: null,
      };
    }
    const numeroStr = Number.parseInt(limpoCap, 10);
    if (!Number.isSafeInteger(numeroStr) || numeroStr < 1) {
      return {
        valido: false,
        erro: MENSAGEM_CAPACIDADE_BANDEJA_INVALIDA,
        permiteBandeja: true,
        unidade,
        unidadeControleDb,
        capacidadeBandeja: null,
      };
    }
    if (numeroStr > LIMITE_MAXIMO_QUANTIDADE_VITRINE) {
      return {
        valido: false,
        erro: MENSAGEM_LIMITE_MAXIMO_CONTAGEM,
        permiteBandeja: true,
        unidade,
        unidadeControleDb,
        capacidadeBandeja: null,
      };
    }
    if (limpoCap.length > MAX_DIGITOS_QUANTIDADE_VITRINE) {
      return {
        valido: false,
        erro: `Informe no máximo ${MAX_DIGITOS_QUANTIDADE_VITRINE} dígitos (1 a ${LIMITE_MAXIMO_QUANTIDADE_VITRINE}).`,
        permiteBandeja: true,
        unidade,
        unidadeControleDb,
        capacidadeBandeja: null,
      };
    }
    return {
      valido: true,
      permiteBandeja: true,
      unidade,
      unidadeControleDb,
      capacidadeBandeja: numeroStr,
    };
  }

  const numero = Number(bruto);

  if (
    !Number.isFinite(numero) ||
    !Number.isInteger(numero) ||
    numero < 1 ||
    numero > LIMITE_MAXIMO_QUANTIDADE_VITRINE
  ) {
    return {
      valido: false,
      erro:
        Number.isFinite(numero) && numero > LIMITE_MAXIMO_QUANTIDADE_VITRINE
          ? MENSAGEM_LIMITE_MAXIMO_CONTAGEM
          : MENSAGEM_CAPACIDADE_BANDEJA_INVALIDA,
      permiteBandeja: true,
      unidade,
      unidadeControleDb,
      capacidadeBandeja: null,
    };
  }

  return {
    valido: true,
    permiteBandeja: true,
    unidade,
    unidadeControleDb,
    capacidadeBandeja: numero,
  };
}

/**
 * Valida os parâmetros de estoque do produto:
 * inteiros estritos, estoque_minimo >= 0, estoque_ideal >= 1, <= 120 e estoque_minimo < estoque_ideal.
 */
export function validarParametrosEstoqueProduto(
  estoqueMinimo: number,
  estoqueIdeal: number
): ValidacaoParametrosEstoque {
  if (!Number.isFinite(estoqueMinimo) || !Number.isFinite(estoqueIdeal)) {
    return { valido: false, erro: 'Informe valores numéricos válidos.' };
  }
  if (!Number.isInteger(estoqueMinimo) || !Number.isInteger(estoqueIdeal)) {
    return {
      valido: false,
      erro: `Informe apenas números inteiros válidos para o estoque mínimo e a meta ideal (0 a ${LIMITE_MAXIMO_QUANTIDADE_VITRINE}).`,
    };
  }
  if (estoqueMinimo < 0) {
    return { valido: false, erro: 'O estoque mínimo não pode ser negativo.' };
  }
  if (
    estoqueMinimo > LIMITE_MAXIMO_QUANTIDADE_VITRINE ||
    estoqueIdeal > LIMITE_MAXIMO_QUANTIDADE_VITRINE
  ) {
    return {
      valido: false,
      erro: `Os parâmetros de estoque devem respeitar o limite máximo de ${LIMITE_MAXIMO_QUANTIDADE_VITRINE}.`,
    };
  }
  if (estoqueIdeal < 1) {
    return {
      valido: false,
      erro: `A meta ideal deve ser um número inteiro entre 1 e ${LIMITE_MAXIMO_QUANTIDADE_VITRINE}.`,
    };
  }
  if (estoqueMinimo >= estoqueIdeal) {
    return { valido: false, erro: MENSAGEM_MINIMO_MENOR_QUE_META };
  }
  return { valido: true };
}

export interface ResultadoValidacaoEntradasEstoqueModal {
  valido: boolean;
  estoqueMinimo: number | null;
  estoqueIdeal: number | null;
  erro?: string;
}

/**
 * Valida estritamente as strings digitadas em Mínimo (0..120) e Meta ideal (1..120)
 * antes de converter, rejeitando decimais ('4.9'), notação científica ('2e2') ou sufixos.
 */
export function validarEntradasParametrosEstoqueModal(
  estoqueMinimoTexto: string,
  estoqueIdealTexto: string
): ResultadoValidacaoEntradasEstoqueModal {
  const valMin = validarQuantidadeContagemVitrine(estoqueMinimoTexto);
  if (!valMin.valido || valMin.quantidade === null) {
    return {
      valido: false,
      estoqueMinimo: null,
      estoqueIdeal: null,
      erro: valMin.acimaDoMaximo
        ? `O estoque mínimo deve respeitar o limite máximo de ${LIMITE_MAXIMO_QUANTIDADE_VITRINE}.`
        : `Estoque mínimo inválido: informe um número inteiro entre 0 e ${LIMITE_MAXIMO_QUANTIDADE_VITRINE}.`,
    };
  }

  const valIdeal = validarQuantidadeReposicaoVitrine(estoqueIdealTexto);
  if (!valIdeal.valido || valIdeal.quantidade === null) {
    return {
      valido: false,
      estoqueMinimo: null,
      estoqueIdeal: null,
      erro: valIdeal.acimaDoMaximo
        ? `A meta ideal deve respeitar o limite máximo de ${LIMITE_MAXIMO_QUANTIDADE_VITRINE}.`
        : `Meta ideal inválida: informe um número inteiro entre 1 e ${LIMITE_MAXIMO_QUANTIDADE_VITRINE}.`,
    };
  }

  const validacaoRelacao = validarParametrosEstoqueProduto(
    valMin.quantidade,
    valIdeal.quantidade
  );
  if (!validacaoRelacao.valido) {
    return {
      valido: false,
      estoqueMinimo: null,
      estoqueIdeal: null,
      erro: validacaoRelacao.erro ?? MENSAGEM_MINIMO_MENOR_QUE_META,
    };
  }

  return {
    valido: true,
    estoqueMinimo: valMin.quantidade,
    estoqueIdeal: valIdeal.quantidade,
  };
}

/**
 * Executa tarefas assíncronas com limite máximo de concorrência simultânea,
 * preservando a ordem exata de entrada nos resultados (evita rajadas 3*N no lote).
 */
export async function executarEmLotesConcorrentes<T, R>(
  itens: ReadonlyArray<T>,
  limiteConcorrencia: number,
  executor: (item: T, indice: number) => Promise<R>
): Promise<R[]> {
  if (itens.length === 0) return [];
  const limite = Math.max(1, Math.floor(limiteConcorrencia));
  const resultados = new Array<R>(itens.length);
  let proximoIndice = 0;

  const trabalhador = async (): Promise<void> => {
    while (proximoIndice < itens.length) {
      const atual = proximoIndice;
      proximoIndice += 1;
      resultados[atual] = await executor(itens[atual]!, atual);
    }
  };

  const totalTrabalhadores = Math.min(limite, itens.length);
  await Promise.all(
    Array.from({ length: totalTrabalhadores }, () => trabalhador())
  );

  return resultados;
}

export function podeGerenciarCatalogoVitrine(
  papel?: PapelUsuario | null
): boolean {
  return papel === 'gestao';
}

export function removerProdutoDeLista(
  produtos: ProdutoSkina[],
  produtoId: string
): ProdutoSkina[] {
  return produtos.filter((p) => p.id !== produtoId);
}

export function montarVisaoVitrine(produtos: ProdutoSkina[]): ItemVitrineView[] {
  const pesoStatus: Record<StatusVitrine, number> = {
    critico: 0,
    atencao: 1,
    abastecido: 2,
  };

  return produtos
    .map((p) => {
      const statusPorSaldo = classificarStatusVitrine(
        p.quantidadeAtual,
        p.estoqueMinimo,
        p.estoqueIdeal
      );
      const status = classificarStatusItemVitrine(p, statusPorSaldo);
      const faltanteParaIdeal = Math.max(0, p.estoqueIdeal - p.quantidadeAtual);
      const percentualOcupacao =
        p.estoqueIdeal > 0
          ? Math.min(100, Math.round((p.quantidadeAtual / p.estoqueIdeal) * 100))
          : 100;
      const cap = Math.max(1, p.equivalencia.capacidadeBandeja ?? 1);
      const bandejasDisponiveis = Number((p.quantidadeAtual / cap).toFixed(1));

      return {
        ...p,
        status,
        tipoAcaoReposicao: classificarTipoReposicao(p),
        faltanteParaIdeal,
        percentualOcupacao,
        bandejasDisponiveis,
      };
    })
    .sort((a, b) => {
      if (a.solicitacaoReposicaoAberta !== b.solicitacaoReposicaoAberta) {
        return a.solicitacaoReposicaoAberta ? -1 : 1;
      }
      if (pesoStatus[a.status] !== pesoStatus[b.status]) {
        return pesoStatus[a.status] - pesoStatus[b.status];
      }
      return a.percentualOcupacao - b.percentualOcupacao;
    });
}

export function obterAlertasReposicao(produtos: ProdutoSkina[]): ItemVitrineView[] {
  const vistos = new Set<string>();
  const alertas: ItemVitrineView[] = [];

  for (const item of montarVisaoVitrine(produtos)) {
    if (vistos.has(item.id)) continue;
    const emAlerta =
      item.status === 'critico' || item.solicitacaoReposicaoAberta;
    if (!emAlerta) continue;
    vistos.add(item.id);
    alertas.push(item);
  }

  return alertas;
}

export function calcularQuantidadeSugeridaReposicao(produto: ProdutoSkina): number {
  const faltante = produto.estoqueIdeal - produto.quantidadeAtual;
  if (faltante > 0) return faltante;
  return produto.loteReposicaoPadrao;
}

export interface ResultadoValidacaoQuantidadeVitrine {
  valido: boolean;
  quantidade: number | null;
  acimaDoMaximo: boolean;
  erro?: string;
}

/**
 * Valida entradas numéricas de contagem na vitrine ou na aba Contagem no intervalo [0, 120] e até 3 dígitos.
 */
export function validarQuantidadeContagemVitrine(
  valor: number | string
): ResultadoValidacaoQuantidadeVitrine {
  if (typeof valor === 'number') {
    if (!Number.isFinite(valor) || !Number.isInteger(valor) || valor < 0) {
      return {
        valido: false,
        quantidade: null,
        acimaDoMaximo: false,
        erro: `Informe uma quantidade inteira entre 0 e ${LIMITE_MAXIMO_QUANTIDADE_VITRINE}.`,
      };
    }
    if (valor > LIMITE_MAXIMO_QUANTIDADE_VITRINE) {
      return {
        valido: false,
        quantidade: null,
        acimaDoMaximo: true,
        erro: MENSAGEM_LIMITE_MAXIMO_CONTAGEM,
      };
    }
    return { valido: true, quantidade: valor, acimaDoMaximo: false };
  }

  const limpo = valor.trim();
  if (!limpo) {
    return {
      valido: false,
      quantidade: null,
      acimaDoMaximo: false,
      erro: `Informe uma quantidade entre 0 e ${LIMITE_MAXIMO_QUANTIDADE_VITRINE}.`,
    };
  }

  if (!/^-?\d+$/.test(limpo)) {
    return {
      valido: false,
      quantidade: null,
      acimaDoMaximo: false,
      erro: `Informe apenas números inteiros entre 0 e ${LIMITE_MAXIMO_QUANTIDADE_VITRINE}.`,
    };
  }

  const numero = Number.parseInt(limpo, 10);
  if (!Number.isSafeInteger(numero) || numero < 0) {
    return {
      valido: false,
      quantidade: null,
      acimaDoMaximo: false,
      erro: 'A quantidade não pode ser negativa.',
    };
  }

  if (numero > LIMITE_MAXIMO_QUANTIDADE_VITRINE) {
    return {
      valido: false,
      quantidade: null,
      acimaDoMaximo: true,
      erro: MENSAGEM_LIMITE_MAXIMO_CONTAGEM,
    };
  }

  if (limpo.length > MAX_DIGITOS_QUANTIDADE_VITRINE) {
    return {
      valido: false,
      quantidade: null,
      acimaDoMaximo: false,
      erro: `Informe no máximo ${MAX_DIGITOS_QUANTIDADE_VITRINE} dígitos (0 a ${LIMITE_MAXIMO_QUANTIDADE_VITRINE}).`,
    };
  }

  return { valido: true, quantidade: numero, acimaDoMaximo: false };
}

/**
 * Valida entradas numéricas de reposição no intervalo [1, 120] e até 3 dígitos.
 */
export function validarQuantidadeReposicaoVitrine(
  valor: number | string
): ResultadoValidacaoQuantidadeVitrine {
  if (typeof valor === 'number') {
    if (!Number.isFinite(valor) || !Number.isInteger(valor) || valor < 1) {
      return {
        valido: false,
        quantidade: null,
        acimaDoMaximo: false,
        erro: `Informe uma quantidade inteira entre 1 e ${LIMITE_MAXIMO_QUANTIDADE_VITRINE}.`,
      };
    }
    if (valor > LIMITE_MAXIMO_QUANTIDADE_VITRINE) {
      return {
        valido: false,
        quantidade: null,
        acimaDoMaximo: true,
        erro: MENSAGEM_LIMITE_MAXIMO_REPOSICAO,
      };
    }
    return { valido: true, quantidade: valor, acimaDoMaximo: false };
  }

  const limpo = valor.trim();
  if (!limpo) {
    return {
      valido: false,
      quantidade: null,
      acimaDoMaximo: false,
    };
  }

  if (!/^-?\d+$/.test(limpo)) {
    return {
      valido: false,
      quantidade: null,
      acimaDoMaximo: false,
      erro: `Informe apenas números inteiros entre 1 e ${LIMITE_MAXIMO_QUANTIDADE_VITRINE}.`,
    };
  }

  const numero = Number.parseInt(limpo, 10);
  if (!Number.isSafeInteger(numero) || numero < 1) {
    return {
      valido: false,
      quantidade: null,
      acimaDoMaximo: false,
      erro: `Informe ao menos 1 unidade (máximo ${LIMITE_MAXIMO_QUANTIDADE_VITRINE}).`,
    };
  }

  if (numero > LIMITE_MAXIMO_QUANTIDADE_VITRINE) {
    return {
      valido: false,
      quantidade: null,
      acimaDoMaximo: true,
      erro: MENSAGEM_LIMITE_MAXIMO_REPOSICAO,
    };
  }

  if (limpo.length > MAX_DIGITOS_QUANTIDADE_VITRINE) {
    return {
      valido: false,
      quantidade: null,
      acimaDoMaximo: false,
      erro: `Informe no máximo ${MAX_DIGITOS_QUANTIDADE_VITRINE} dígitos (1 a ${LIMITE_MAXIMO_QUANTIDADE_VITRINE}).`,
    };
  }

  return { valido: true, quantidade: numero, acimaDoMaximo: false };
}

/**
 * Extrai estritamente o inteiro positivo (1..120, até 3 dígitos) digitado no campo controlado "Repor",
 * retornando null para vazio, zero, negativo, acima de 120 ou texto inválido — nunca aplicando fallback oculto.
 */
export function extrairQuantidadeReposicaoInput(
  valorDigitado: string
): number | null {
  const res = validarQuantidadeReposicaoVitrine(valorDigitado);
  return res.valido ? res.quantidade : null;
}

/**
 * Mantém estável o valor digitado pelo operador em "Repor (un)" mesmo após confirmações
 * seguidas ou atualizações de saldoAtual via Realtime, recalculando o valor sugerido
 * apenas quando o card passa a representar outro produto (mudança de produtoId).
 */
export function resolverInputReposicaoCard(params: {
  produtoIdAnterior: string;
  produtoIdAtual: string;
  inputAtual: string;
  sugestaoNovoProduto: number;
}): string {
  if (params.produtoIdAnterior !== params.produtoIdAtual) {
    return String(Math.max(1, Math.round(params.sugestaoNovoProduto)));
  }
  return params.inputAtual;
}

export interface ConfiguracaoPesoPaesNormalizada {
  valido: boolean;
  erro?: string;
  permiteKg: boolean;
  pesoReferenciaKg: number | null;
  basePesoReferencia: BasePesoReferenciaPaes | null;
}

/**
 * Formata um peso em quilogramas com 2 casas decimais no padrão pt-BR (ex.: "3,00 kg", "0,05 kg").
 */
export function formatarPesoKgBr(
  valorKg: number,
  incluirUnidade: boolean = true
): string {
  const seguro = Number.isFinite(valorKg) ? Math.max(0, valorKg) : 0;
  const numeroFmt = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(seguro);
  return incluirUnidade ? `${numeroFmt} kg` : numeroFmt;
}

/**
 * Normaliza e valida o peso de referência em kg (por unidade ou por bandeja)
 * exclusivamente para itens do setor de Pães ('forno' | 'panificacao' + 'producao_propria').
 * Nos demais setores, limpa sempre para null.
 */
export function normalizarPesoReferenciaPaes(params: {
  setor: SetorProdutoVitrine;
  origem: OrigemProdutoDb;
  pesoReferenciaKg?: number | string | null;
  basePesoReferencia?: BasePesoReferenciaPaes | null;
}): ConfiguracaoPesoPaesNormalizada {
  const permiteKg = permiteBandejaProducaoPaes(params.setor, params.origem);
  if (!permiteKg) {
    return {
      valido: true,
      permiteKg: false,
      pesoReferenciaKg: null,
      basePesoReferencia: null,
    };
  }

  const baseEfetiva: BasePesoReferenciaPaes =
    params.basePesoReferencia === 'bdj' ? 'bdj' : 'un';
  const bruto = params.pesoReferenciaKg;

  if (
    bruto === null ||
    bruto === undefined ||
    (typeof bruto === 'string' && bruto.trim() === '')
  ) {
    return {
      valido: true,
      permiteKg: true,
      pesoReferenciaKg: null,
      basePesoReferencia: null,
    };
  }

  let numero: number;
  if (typeof bruto === 'string') {
    const limpo = bruto.trim().replace(',', '.');
    if (!/^\d+(?:\.\d{1,4})?$/.test(limpo)) {
      return {
        valido: false,
        erro: MENSAGEM_PESO_REFERENCIA_INVALIDO,
        permiteKg: true,
        pesoReferenciaKg: null,
        basePesoReferencia: null,
      };
    }
    numero = Number.parseFloat(limpo);
  } else {
    numero = Number(bruto);
  }

  if (!Number.isFinite(numero) || numero <= 0 || numero > 50) {
    return {
      valido: false,
      erro: MENSAGEM_PESO_REFERENCIA_INVALIDO,
      permiteKg: true,
      pesoReferenciaKg: null,
      basePesoReferencia: null,
    };
  }

  return {
    valido: true,
    permiteKg: true,
    pesoReferenciaKg: Number(numero.toFixed(4)),
    basePesoReferencia: baseEfetiva,
  };
}

export interface EstadoFormularioModalProduto {
  nome: string;
  categoria: CategoriaProdutoVitrine;
  origemProduto: OrigemProdutoDb;
  codigoPdv: string;
  unidade: UnidadeVitrine;
  saldoInicial: string;
  estoqueMinimo: string;
  estoqueIdeal: string;
  capacidadeBandeja: string;
  pesoReferenciaKg: string;
  basePesoReferencia: BasePesoReferenciaPaes;
}

/**
 * Inicializa todos os campos do modal Novo/Editar Produto a partir dos dados mais recentes
 * do produto selecionado (ou valores limpos de criação), evitando herdar estado antigo.
 */
export function inicializarFormularioModalProduto(
  produtoEdicao?: Pick<
    ProdutoSkina,
    | 'id'
    | 'nome'
    | 'categoria'
    | 'origem'
    | 'codigoPdv'
    | 'unidade'
    | 'quantidadeAtual'
    | 'estoqueMinimo'
    | 'estoqueIdeal'
    | 'equivalencia'
  > | null
): EstadoFormularioModalProduto {
  if (!produtoEdicao) {
    return {
      nome: '',
      categoria: 'forno',
      origemProduto: 'producao_propria',
      codigoPdv: '',
      unidade: 'un',
      saldoInicial: '10',
      estoqueMinimo: '4',
      estoqueIdeal: '15',
      capacidadeBandeja: '',
      pesoReferenciaKg: formatarPesoKgBr(PADRAO_LOJA_PESO_UNIDADE_PAES_KG, false),
      basePesoReferencia: 'un',
    };
  }

  const categoria = produtoEdicao.categoria;
  const origemProduto: OrigemProdutoDb =
    produtoEdicao.origem ?? obterOrigemPadraoPorSetor(categoria);
  const aceitaBandeja = permiteBandejaProducaoPaes(categoria, origemProduto);
  const capSalva = produtoEdicao.equivalencia.capacidadeBandeja;
  const pesoSalvo = produtoEdicao.equivalencia.pesoReferenciaKg;
  const basePesoSalva: BasePesoReferenciaPaes =
    produtoEdicao.equivalencia.basePesoReferencia === 'bdj' ? 'bdj' : 'un';

  return {
    nome: produtoEdicao.nome,
    categoria,
    origemProduto,
    codigoPdv: produtoEdicao.codigoPdv ?? '',
    unidade: aceitaBandeja ? produtoEdicao.unidade : 'un',
    saldoInicial: String(produtoEdicao.quantidadeAtual),
    estoqueMinimo: String(produtoEdicao.estoqueMinimo),
    estoqueIdeal: String(produtoEdicao.estoqueIdeal),
    capacidadeBandeja:
      aceitaBandeja && capSalva !== null && capSalva >= 1
        ? String(capSalva)
        : '',
    pesoReferenciaKg:
      aceitaBandeja && pesoSalvo !== null && pesoSalvo !== undefined && pesoSalvo > 0
        ? formatarPesoKgBr(pesoSalvo, false)
        : '',
    basePesoReferencia: aceitaBandeja ? basePesoSalva : 'un',
  };
}

/**
 * Indica se a conferência em lote deve atualizar o saldo ao vivo (estoque_vitrine)
 * e os alertas ativos (alertas_reposicao) do dia corrente.
 * Contagens retroativas (dataReferencia < hoje) registram apenas o histórico em
 * conferencias_vitrine, preservando intactos o saldo e os alertas ao vivo de hoje.
 */
export function deveSincronizarSaldoAoVivoNaContagem(
  dataReferencia?: string | null,
  referenciaHoje: Date = new Date()
): boolean {
  if (!dataReferencia || !dataReferencia.trim()) {
    return true;
  }
  const dataIso = normalizarDataReferenciaIso(dataReferencia, referenciaHoje);
  return !dataEhRetroativa(dataIso, referenciaHoje);
}

/**
 * Resolve o saldo anterior de um produto antes de um timestamp específico a partir
 * do histórico conhecido de conferências (útil para calcular diferenca histórica
 * precisa em contagens retroativas sem misturar com o saldo ao vivo de hoje).
 */
export function obterSaldoAnteriorHistoricoProduto(
  conferencias: ReadonlyArray<HistoricoConferenciaVitrine>,
  produtoId: string,
  antesDeIso: string
): number | null {
  const tsAlvo = new Date(antesDeIso).getTime();
  if (!Number.isFinite(tsAlvo)) {
    return null;
  }

  let melhorTs = Number.NEGATIVE_INFINITY;
  let melhorSaldo: number | null = null;

  for (const conf of conferencias) {
    const tsConf = new Date(conf.criadoEm).getTime();
    if (!Number.isFinite(tsConf) || tsConf >= tsAlvo) {
      continue;
    }
    const item = conf.itens.find((i) => i.produtoId === produtoId);
    if (!item) continue;

    if (tsConf > melhorTs) {
      melhorTs = tsConf;
      melhorSaldo = item.quantidadeDigitada;
    }
  }

  return melhorSaldo;
}

/**
 * Aplica uma contagem em lote na lista de produtos em memória apenas quando a data
 * da contagem pertence ao dia atual; se for retroativa, preserva 100% dos saldos
 * e alertas ao vivo da vitrine.
 */
export function aplicarContagemLoteEmProdutos(
  produtos: ProdutoSkina[],
  itensReconciliados: ReadonlyArray<
    Pick<ItemReconciliacaoInventario, 'produtoId' | 'contagemFisica'>
  >,
  dataReferencia: string,
  agoraAtualizacaoIso: string = new Date().toISOString(),
  referenciaHoje: Date = new Date()
): ProdutoSkina[] {
  if (!deveSincronizarSaldoAoVivoNaContagem(dataReferencia, referenciaHoje)) {
    return produtos;
  }

  const mapaContagem = new Map<string, number>();
  for (const rec of itensReconciliados) {
    mapaContagem.set(rec.produtoId, rec.contagemFisica);
  }

  return produtos.map((p) => {
    const contagemFisica = mapaContagem.get(p.id);
    if (contagemFisica === undefined) return p;
    const emAlerta = contagemFisica <= p.estoqueMinimo;
    return {
      ...p,
      quantidadeAtual: contagemFisica,
      solicitacaoReposicaoAberta: emAlerta,
      nivelAlertaAberto: emAlerta
        ? contagemFisica === 0
          ? 'critico'
          : 'atencao'
        : null,
      atualizadoEm: agoraAtualizacaoIso,
    };
  });
}

/**
 * Aplica contagem digitada para um produto mantendo unicidade de alerta:
 * abre/mantém alerta se quantidade <= estoqueMinimo e encerra se > estoqueMinimo.
 */
export function aplicarContagemDigitadaEmLista(
  produtos: ProdutoSkina[],
  produtoId: string,
  quantidadeDigitada: number,
  agoraIso: string = new Date().toISOString()
): ProdutoSkina[] {
  const qtdSegura = Math.min(
    LIMITE_MAXIMO_QUANTIDADE_VITRINE,
    Math.max(0, Math.round(quantidadeDigitada))
  );
  return produtos.map((p) => {
    if (p.id !== produtoId) return p;
    const emAlertaPorSaldo = qtdSegura <= p.estoqueMinimo;
    return {
      ...p,
      quantidadeAtual: qtdSegura,
      solicitacaoReposicaoAberta: emAlertaPorSaldo,
      nivelAlertaAberto: emAlertaPorSaldo
        ? qtdSegura === 0
          ? 'critico'
          : 'atencao'
        : null,
      atualizadoEm: agoraIso,
    };
  });
}

/**
 * Aplica reposição para um produto encerrando o alerta quando novoSaldo > estoqueMinimo.
 */
export function aplicarReposicaoEmLista(
  produtos: ProdutoSkina[],
  produtoId: string,
  quantidadeReposta: number,
  agoraIso: string = new Date().toISOString(),
  novoSaldoConfirmado?: number
): ProdutoSkina[] {
  const qtdSegura = Math.min(
    LIMITE_MAXIMO_QUANTIDADE_VITRINE,
    Math.max(1, Math.round(quantidadeReposta))
  );
  return produtos.map((p) => {
    if (p.id !== produtoId) return p;
    const novoSaldo =
      novoSaldoConfirmado !== undefined
        ? Math.min(
            LIMITE_MAXIMO_QUANTIDADE_VITRINE,
            Math.max(0, Math.round(novoSaldoConfirmado))
          )
        : Math.min(
            LIMITE_MAXIMO_QUANTIDADE_VITRINE,
            p.quantidadeAtual + qtdSegura
          );
    const encerraAlerta = novoSaldo > p.estoqueMinimo;
    return {
      ...p,
      quantidadeAtual: novoSaldo,
      solicitacaoReposicaoAberta: encerraAlerta
        ? false
        : p.solicitacaoReposicaoAberta,
      nivelAlertaAberto: encerraAlerta
        ? null
        : novoSaldo === 0
        ? 'critico'
        : p.nivelAlertaAberto ?? 'atencao',
      atualizadoEm: agoraIso,
    };
  });
}

// ============================================================================
// 2. BUSCA PREDITIVA (SEM CÓDIGO 99) E CONFERÊNCIA DE VITRINE
// ============================================================================

export interface ResultadoBuscaBalcao {
  resultados: ProdutoSkina[];
  alertaCodigo99: boolean;
  matchExatoCodigoBarras: ProdutoSkina | null;
}

function normalizarTextoBusca(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function buscarProdutosPreditivo(
  produtos: ProdutoSkina[],
  termo: string
): ResultadoBuscaBalcao {
  const limpo = normalizarTextoBusca(termo);
  if (!limpo) {
    return {
      resultados: produtos.filter((p) => p.top15),
      alertaCodigo99: false,
      matchExatoCodigoBarras: null,
    };
  }

  const alertaCodigo99 =
    /^0*99$/.test(limpo) ||
    limpo.includes('diverso') ||
    limpo.includes('cod 99') ||
    limpo.includes('codigo 99');

  const matchExatoCodigoBarras =
    produtos.find(
      (p) =>
        (p.codigoBarras && p.codigoBarras === limpo) ||
        p.codigoPdv.toLowerCase() === limpo
    ) ?? null;

  if (alertaCodigo99) {
    return {
      resultados: produtos.filter((p) => p.top15),
      alertaCodigo99: true,
      matchExatoCodigoBarras: null,
    };
  }

  const resultados = produtos.filter((p) => {
    const nome = normalizarTextoBusca(p.nome);
    const apelidos = p.apelidos.map(normalizarTextoBusca);
    return (
      nome.includes(limpo) ||
      p.codigoPdv.includes(limpo) ||
      (Boolean(p.codigoBarras) && p.codigoBarras.includes(limpo)) ||
      apelidos.some((ap) => ap.includes(limpo))
    );
  });

  return {
    resultados,
    alertaCodigo99: false,
    matchExatoCodigoBarras,
  };
}

export function reconciliarItemInventario(
  produto: ProdutoSkina,
  contagemFisicaUnidades: number
): ItemReconciliacaoInventario {
  const cap = Math.max(1, produto.equivalencia.capacidadeBandeja ?? 1);
  const saldoEsperado = Math.max(0, produto.quantidadeAtual);
  const fisico = Math.min(
    LIMITE_MAXIMO_QUANTIDADE_VITRINE,
    Math.max(0, Math.round(contagemFisicaUnidades))
  );
  const divergenciaUnidades = fisico - saldoEsperado;
  const divergenciaBandejas = Number((divergenciaUnidades / cap).toFixed(2));

  return {
    produtoId: produto.id,
    produtoNome: produto.nome,
    unidade: produto.unidade,
    capacidadeBandeja: cap,
    estoqueInicial: produto.estoqueInicial,
    saldoEsperado,
    contagemFisica: fisico,
    divergenciaUnidades,
    divergenciaBandejas,
  };
}

// ============================================================================
// 3. AGRUPAMENTO DE CONFERÊNCIAS E TURNOS ("MANHÃ" E "TARDE" COM HORÁRIO EXATO)
// ============================================================================

export type TurnoConferenciaVitrine = TurnoConferencia;

export type TurnoConferenciaEntrada =
  | TurnoConferenciaVitrine
  | 'abertura'
  | 'troca_turno'
  | 'fechamento';

export const ORDEM_TURNOS_CONFERENCIA: readonly TurnoConferenciaVitrine[] = [
  'manha',
  'tarde',
] as const;

export const ROTULO_TURNO_CONFERENCIA: Record<TurnoConferenciaVitrine, string> =
  {
    manha: 'Manhã',
    tarde: 'Tarde',
  };

/**
 * Pré-seleciona o turno padrão pelo horário local atual:
 * - Antes das 12:00 -> 'manha' (Manhã)
 * - A partir das 12:00 -> 'tarde' (Tarde)
 */
export function obterTurnoPadraoPorHorario(
  referenciaAgora: Date = new Date()
): TurnoConferenciaVitrine {
  return referenciaAgora.getHours() < 12 ? 'manha' : 'tarde';
}

/**
 * Converte valores atuais ou legados de turno para exclusivamente 'manha' ou 'tarde'.
 */
export function normalizarTurnoConferencia(
  turno?: string | null
): TurnoConferenciaVitrine | undefined {
  if (turno === 'manha' || turno === 'abertura') return 'manha';
  if (
    turno === 'tarde' ||
    turno === 'troca_turno' ||
    turno === 'fechamento'
  ) {
    return 'tarde';
  }
  return undefined;
}

/**
 * Marcadores determinísticos em milissegundos no TIMESTAMPTZ de public.conferencias_vitrine
 * para preservar o turno escolhido (Manhã = 101ms, Tarde = 202ms; legado 303ms mapeia para Tarde)
 * e distinguir ajustes unitários rápidos feitos nos cards da Vitrine (404ms) sem alterar as 6 tabelas.
 */
export const MARCADOR_MS_TURNO_CONFERENCIA: Record<
  TurnoConferenciaVitrine,
  number
> = {
  manha: 101,
  tarde: 202,
};

export const MARCADOR_MS_AJUSTE_AVULSO_VITRINE = 404;

export function aplicarMarcadorTurnoEmTimestamp(
  isoTimestamp: string,
  turno: TurnoConferenciaVitrine
): string {
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) {
    return isoTimestamp;
  }
  const turnoNormalizado = normalizarTurnoConferencia(turno) ?? 'tarde';
  dt.setUTCMilliseconds(MARCADOR_MS_TURNO_CONFERENCIA[turnoNormalizado]);
  return dt.toISOString();
}

export function aplicarMarcadorAjusteAvulsoEmTimestamp(
  isoTimestamp: string = new Date().toISOString()
): string {
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) {
    return isoTimestamp;
  }
  dt.setUTCMilliseconds(MARCADOR_MS_AJUSTE_AVULSO_VITRINE);
  return dt.toISOString();
}

export function ehTimestampAjusteAvulsoVitrine(isoTimestamp: string): boolean {
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) {
    return false;
  }
  return dt.getUTCMilliseconds() === MARCADOR_MS_AJUSTE_AVULSO_VITRINE;
}

export function extrairTurnoDeTimestampConferencia(
  isoTimestamp: string
): TurnoConferenciaVitrine | undefined {
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) {
    return undefined;
  }
  const ms = dt.getUTCMilliseconds();
  if (ms === MARCADOR_MS_TURNO_CONFERENCIA.manha) return 'manha';
  if (ms === MARCADOR_MS_TURNO_CONFERENCIA.tarde || ms === 303) return 'tarde';
  return undefined;
}

export interface ReferenciaTurnoConferencia
  extends Pick<
    RegistroInventarioDiario,
    | 'dataReferencia'
    | 'turno'
    | 'horarioConclusao'
    | 'registradoEm'
    | 'descricao'
    | 'setoresSelecionados'
  > {
  id?: string;
  conferenciaIds?: string[];
}

export interface LinhaConferenciaParaAgrupar {
  id: string;
  usuarioId: string;
  responsavelNome: string;
  responsavelPapel?: PapelUsuario;
  produtoId: string;
  produtoNome: string;
  unidade: string;
  quantidadeDigitada: number;
  criadoEm: string;
  dataReferencia?: string;
  turno?: TurnoConferenciaVitrine;
  ajusteAvulso?: boolean;
}

export interface ItemConferenciaAgrupado {
  produtoId: string;
  produtoNome: string;
  unidade: string;
  quantidadeDigitada: number;
}

export interface HistoricoConferenciaVitrine {
  id: string;
  usuarioId: string;
  criadoEm: string;
  dataReferencia?: string;
  turno?: TurnoConferenciaVitrine;
  descricao?: string;
  setoresSelecionados?: CategoriaProdutoVitrine[];
  ajusteAvulso?: boolean;
  responsavelNome: string;
  responsavelPapel?: PapelUsuario;
  totalItens: number;
  itens: ItemConferenciaAgrupado[];
  resumoItens: string;
}

export type FiltroPeriodoConferencias = 'hoje' | '7dias' | 'mes' | 'todas';

export type ContagemPorPeriodoConferencias = Record<
  FiltroPeriodoConferencias,
  number
>;

export type TomSeloPerfilConferencia = 'gestao' | 'balcao';

export interface ItemConferenciaComVariacao extends ItemConferenciaAgrupado {
  /** Diferença em relação à contagem imediatamente anterior do mesmo produto (null se for a 1ª do histórico). */
  variacao: number | null;
}

export interface RegistroConferenciaExibicao {
  id: string;
  usuarioId: string;
  criadoEm: string;
  horario: string;
  turno?: TurnoConferenciaVitrine;
  descricao?: string;
  responsavelNome: string;
  responsavelRotulo: string;
  responsavelPapelRotulo: string;
  tomPerfil: TomSeloPerfilConferencia;
  totalItens: number;
  itens: ItemConferenciaComVariacao[];
}

export interface GrupoConferenciaPorDia {
  dataIso: string;
  rotuloData: string;
  registros: RegistroConferenciaExibicao[];
}

export interface ResponsavelDiaConferencia {
  rotulo: string;
  tomPerfil: TomSeloPerfilConferencia;
}

export interface ItemResumoDiaConferencia {
  produtoId: string;
  produtoNome: string;
  unidade: string;
  /** Saldo mais recente registrado na vitrine para o produto neste dia. */
  saldoFinal: number;
  /** Variação líquida do dia (Delta) em relação ao encerramento do dia anterior (null se não houver dia anterior). */
  variacaoDia: number | null;
  /** Soma das entradas (+) observadas nas contagens deste produto ao longo do dia (zero dados financeiros). */
  entradaObservada: number;
  /** Soma das reduções (-) observadas nas contagens deste produto ao longo do dia (zero dados financeiros). */
  saidaObservada: number;
  /** Movimentação líquida observada no dia (vs. dia anterior ou vs. 1ª contagem do dia quando houver >1 leitura). */
  movimentacaoLiquidaDia: number | null;
  /** Destaque visual discreto em vermelho quando o saldo final estiver zerado (0). */
  zerado: boolean;
}

export interface ItemTurnoConferencia {
  produtoId: string;
  produtoNome: string;
  unidade: string;
  quantidadeDigitada: number;
  /** Variação (Delta) do produto neste fluxo em relação ao saldo anterior ao turno (ou 1ª contagem do turno). */
  variacao: number | null;
  zerado: boolean;
}

export interface ResumoTurnoDiaConferencia {
  turno: TurnoConferenciaVitrine;
  rotuloTurno: string;
  possuiRegistros: boolean;
  totalCheckpoints: number;
  totalItensConferidos: number;
  ultimoHorario: string | null;
  responsaveis: ResponsavelDiaConferencia[];
  itens: ItemTurnoConferencia[];
  registros: RegistroConferenciaExibicao[];
}

export interface DiaConferenciaConsolidado {
  dataIso: string;
  rotuloData: string;
  totalCheckpoints: number;
  ultimoHorario: string;
  responsaveis: ResponsavelDiaConferencia[];
  resumoResponsaveis: string;
  resumoProdutos: ItemResumoDiaConferencia[];
  turnos: ResumoTurnoDiaConferencia[];
}

const JANELA_AGRUPAMENTO_LOTE_MS = 5000;

/**
 * Agrupa linhas de public.conferencias_vitrine salvas no mesmo lote
 * (mesmo usuario_id com diferença de até 5 segundos em criado_em).
 */
export function agruparConferenciasPorLote(
  linhas: LinhaConferenciaParaAgrupar[],
  limiteGrupos: number = 40
): HistoricoConferenciaVitrine[] {
  if (linhas.length === 0) return [];

  const ordenadas = [...linhas].sort(
    (a, b) => new Date(b.criadoEm).getTime() - new Date(a.criadoEm).getTime()
  );

  interface GrupoEmConstrucao {
    id: string;
    usuarioId: string;
    criadoEm: string;
    dataReferencia: string;
    turno?: TurnoConferenciaVitrine;
    ajusteAvulso: boolean;
    tsReferencia: number;
    responsavelNome: string;
    responsavelPapel?: PapelUsuario;
    produtosIds: Set<string>;
    itens: ItemConferenciaAgrupado[];
  }

  const grupos: GrupoEmConstrucao[] = [];

  for (const linha of ordenadas) {
    const tsLinha = new Date(linha.criadoEm).getTime();
    const dataLinha = linha.dataReferencia
      ? diaLocalDeIso(linha.dataReferencia)
      : diaLocalDeIso(linha.criadoEm);
    const ehAvulso =
      Boolean(linha.ajusteAvulso) ||
      ehTimestampAjusteAvulsoVitrine(linha.criadoEm);
    const turnoLinha = ehAvulso
      ? undefined
      : linha.turno ?? extrairTurnoDeTimestampConferencia(linha.criadoEm);
    const ultimoGrupo = grupos[grupos.length - 1];

    // Se ambos têm marcador explícito de turno, o criado_em do lote é idêntico (tolerância ampla p/ oscilação de rede).
    // Ajustes avulsos feitos nos cards da Vitrine nunca são fundidos entre si nem misturados com turnos formais.
    const janelaPermitidaMs =
      ultimoGrupo?.turno && turnoLinha && ultimoGrupo.turno === turnoLinha
        ? 60_000
        : JANELA_AGRUPAMENTO_LOTE_MS;

    const pertenceAoMesmoLote =
      !ehAvulso &&
      Boolean(ultimoGrupo) &&
      !ultimoGrupo.ajusteAvulso &&
      ultimoGrupo.usuarioId === linha.usuarioId &&
      ultimoGrupo.dataReferencia === dataLinha &&
      Boolean(ultimoGrupo.turno) === Boolean(turnoLinha) &&
      (!ultimoGrupo.turno ||
        !turnoLinha ||
        ultimoGrupo.turno === turnoLinha) &&
      Number.isFinite(tsLinha) &&
      Number.isFinite(ultimoGrupo.tsReferencia) &&
      Math.abs(ultimoGrupo.tsReferencia - tsLinha) <= janelaPermitidaMs &&
      !ultimoGrupo.produtosIds.has(linha.produtoId);

    if (pertenceAoMesmoLote && ultimoGrupo) {
      if (!ultimoGrupo.turno && turnoLinha) {
        ultimoGrupo.turno = turnoLinha;
      }
      ultimoGrupo.produtosIds.add(linha.produtoId);
      ultimoGrupo.itens.push({
        produtoId: linha.produtoId,
        produtoNome: linha.produtoNome,
        unidade: linha.unidade,
        quantidadeDigitada: linha.quantidadeDigitada,
      });
    } else {
      grupos.push({
        id: linha.id,
        usuarioId: linha.usuarioId,
        criadoEm: linha.criadoEm,
        dataReferencia: dataLinha,
        turno: turnoLinha,
        ajusteAvulso: ehAvulso,
        tsReferencia: tsLinha,
        responsavelNome: linha.responsavelNome,
        responsavelPapel: linha.responsavelPapel,
        produtosIds: new Set([linha.produtoId]),
        itens: [
          {
            produtoId: linha.produtoId,
            produtoNome: linha.produtoNome,
            unidade: linha.unidade,
            quantidadeDigitada: linha.quantidadeDigitada,
          },
        ],
      });
    }
  }

  return grupos.slice(0, Math.max(1, limiteGrupos)).map((g) => {
    const itensOrdenados = [...g.itens].sort((a, b) =>
      a.produtoNome.localeCompare(b.produtoNome, 'pt-BR')
    );
    const resumoItens = itensOrdenados
      .map((item) => `${item.produtoNome}: ${item.quantidadeDigitada}`)
      .join(' · ');

    return {
      id: g.id,
      usuarioId: g.usuarioId,
      criadoEm: g.criadoEm,
      dataReferencia: g.dataReferencia,
      ...(g.turno ? { turno: g.turno } : {}),
      ...(g.ajusteAvulso ? { ajusteAvulso: true } : {}),
      responsavelNome: g.responsavelNome,
      ...(g.responsavelPapel ? { responsavelPapel: g.responsavelPapel } : {}),
      totalItens: itensOrdenados.length,
      itens: itensOrdenados,
      resumoItens,
    };
  });
}

export function formatarRotuloPerfilConferencia(nome: string): string {
  const limpo = nome
    .replace(/\s*\((?:gest[aã]o|balc[aã]o|produ[cç][aã]o)\)\s*$/i, '')
    .trim();
  return limpo || nome.trim() || 'Equipe Skina do Pão';
}

export function classificarTomPerfilConferencia(
  responsavelNome: string,
  responsavelPapel?: PapelUsuario
): TomSeloPerfilConferencia {
  if (responsavelPapel === 'balcao') return 'balcao';
  if (responsavelPapel === 'gestao') return 'gestao';

  const normalizado = normalizarTextoBusca(responsavelNome);
  if (normalizado.includes('balcao') || normalizado.includes('atendimento')) {
    return 'balcao';
  }
  return 'gestao';
}

export function obterRotuloPapelConferencia(
  tomPerfil: TomSeloPerfilConferencia,
  responsavelPapel?: PapelUsuario
): string {
  if (responsavelPapel === 'producao') return 'Produção';
  if (responsavelPapel === 'balcao' || tomPerfil === 'balcao') {
    return 'Equipe Balcão';
  }
  return 'Empresária / Gestão';
}

export function obterDataIsoConferencia(
  conf: Pick<HistoricoConferenciaVitrine, 'criadoEm' | 'dataReferencia'>
): string {
  if (conf.dataReferencia && /^\d{4}-\d{2}-\d{2}$/.test(conf.dataReferencia)) {
    return conf.dataReferencia;
  }
  return diaLocalDeIso(conf.criadoEm);
}

/**
 * Verifica se uma data YYYY-MM-DD pertence ao filtro de período selecionado.
 * - 'hoje': exatamente a data local de hoje
 * - '7dias': últimos 7 dias incluindo hoje [hoje - 6 dias, hoje]
 * - 'mes': últimos 30 dias incluindo hoje [hoje - 29 dias, hoje]
 * - 'todas': qualquer data
 */
export function dataPertenceAoPeriodoConferencia(
  dataIso: string,
  periodo: FiltroPeriodoConferencias,
  referenciaHoje: Date = new Date()
): boolean {
  if (periodo === 'todas') return true;

  const diaYmd = diaLocalDeIso(dataIso);
  const hojeYmd = dataLocalIso(referenciaHoje);

  if (periodo === 'hoje') {
    return diaYmd === hojeYmd;
  }

  if (periodo === '7dias') {
    const inicio7d = inicioSemanaLocalIso(hojeYmd);
    return diaYmd >= inicio7d && diaYmd <= hojeYmd;
  }

  const inicioMes = inicioUltimoMesLocalIso(hojeYmd);
  return diaYmd >= inicioMes && diaYmd <= hojeYmd;
}

/**
 * Filtra conferências pelo período selecionado ('hoje' | '7dias' | 'mes' | 'todas').
 */
export function filtrarConferenciasPorPeriodo(
  conferencias: ReadonlyArray<HistoricoConferenciaVitrine>,
  periodo: FiltroPeriodoConferencias,
  referenciaHoje: Date = new Date()
): HistoricoConferenciaVitrine[] {
  if (periodo === 'todas') return [...conferencias];
  return conferencias.filter((conf) =>
    dataPertenceAoPeriodoConferencia(
      obterDataIsoConferencia(conf),
      periodo,
      referenciaHoje
    )
  );
}

/**
 * Calcula a quantidade de conferências disponíveis para cada filtro rápido de período.
 */
export function contarConferenciasPorPeriodo(
  conferencias: ReadonlyArray<HistoricoConferenciaVitrine>,
  referenciaHoje: Date = new Date()
): ContagemPorPeriodoConferencias {
  let hoje = 0;
  let seteDias = 0;
  let mes = 0;

  for (const conf of conferencias) {
    const dataIso = obterDataIsoConferencia(conf);
    if (dataPertenceAoPeriodoConferencia(dataIso, 'hoje', referenciaHoje)) {
      hoje += 1;
    }
    if (dataPertenceAoPeriodoConferencia(dataIso, '7dias', referenciaHoje)) {
      seteDias += 1;
    }
    if (dataPertenceAoPeriodoConferencia(dataIso, 'mes', referenciaHoje)) {
      mes += 1;
    }
  }

  return {
    hoje,
    '7dias': seteDias,
    mes,
    todas: conferencias.length,
  };
}

/**
 * Garante que, ao salvar uma contagem com data retroativa (ex.: 30/11/2026),
 * o filtro de período exiba imediatamente a data salva caso o filtro atual não a cubra.
 */
export function escolherFiltroPeriodoParaData(
  filtroAtual: FiltroPeriodoConferencias,
  dataReferencia: string,
  referenciaHoje: Date = new Date()
): FiltroPeriodoConferencias {
  const diaYmd = normalizarDataReferenciaIso(dataReferencia, referenciaHoje);
  if (dataPertenceAoPeriodoConferencia(diaYmd, filtroAtual, referenciaHoje)) {
    return filtroAtual;
  }
  if (dataPertenceAoPeriodoConferencia(diaYmd, '7dias', referenciaHoje)) {
    return '7dias';
  }
  if (dataPertenceAoPeriodoConferencia(diaYmd, 'mes', referenciaHoje)) {
    return 'mes';
  }
  return 'todas';
}

/**
 * Agrupa o histórico de conferências por data em ordem cronológica decrescente
 * ("Hoje, DD/MM/AAAA", "Ontem, DD/MM/AAAA" ou "DD/MM/AAAA", sem travessão)
 * e calcula a variação (Delta) de cada produto em relação à contagem imediatamente anterior.
 */
export function agruparHistoricoConferenciasPorDia(
  conferencias: ReadonlyArray<HistoricoConferenciaVitrine>,
  referenciaHoje: Date = new Date(),
  historicoCompletoParaDelta?: ReadonlyArray<HistoricoConferenciaVitrine>
): GrupoConferenciaPorDia[] {
  if (conferencias.length === 0) return [];

  const baseDelta =
    historicoCompletoParaDelta && historicoCompletoParaDelta.length > 0
      ? historicoCompletoParaDelta
      : conferencias;

  const baseComIndice = baseDelta.map((conf, idx) => ({
    conf,
    idx,
    ts: new Date(conf.criadoEm).getTime(),
  }));

  // Ordena do mais antigo ao mais recente para calcular o Delta real por produto
  const cronologicaAsc = [...baseComIndice].sort((a, b) => {
    const dataA = obterDataIsoConferencia(a.conf);
    const dataB = obterDataIsoConferencia(b.conf);
    if (dataA !== dataB) {
      return dataA.localeCompare(dataB);
    }
    const aValido = Number.isFinite(a.ts);
    const bValido = Number.isFinite(b.ts);
    if (aValido && bValido && a.ts !== b.ts) {
      return a.ts - b.ts;
    }
    return b.idx - a.idx;
  });

  const ultimoSaldoPorProduto = new Map<string, number>();
  const enriquecidosPorId = new Map<string, RegistroConferenciaExibicao>();

  for (const { conf } of cronologicaAsc) {
    const itensComVariacao: ItemConferenciaComVariacao[] = conf.itens.map(
      (item) => {
        const anterior = ultimoSaldoPorProduto.get(item.produtoId);
        const variacao =
          anterior === undefined ? null : item.quantidadeDigitada - anterior;
        ultimoSaldoPorProduto.set(item.produtoId, item.quantidadeDigitada);

        return {
          ...item,
          variacao,
        };
      }
    );

    const ehAvulso =
      Boolean(conf.ajusteAvulso) || ehTimestampAjusteAvulsoVitrine(conf.criadoEm);
    const tomPerfil = classificarTomPerfilConferencia(
      conf.responsavelNome,
      conf.responsavelPapel
    );

    enriquecidosPorId.set(conf.id, {
      id: conf.id,
      usuarioId: conf.usuarioId,
      criadoEm: conf.criadoEm,
      horario: formatarHoraBr(conf.criadoEm),
      ...(ehAvulso ? {} : { turno: classificarTurnoConferencia(conf) }),
      ...(conf.descricao ? { descricao: conf.descricao } : {}),
      responsavelNome: conf.responsavelNome,
      responsavelRotulo: formatarRotuloPerfilConferencia(conf.responsavelNome),
      responsavelPapelRotulo: obterRotuloPapelConferencia(
        tomPerfil,
        conf.responsavelPapel
      ),
      tomPerfil,
      totalItens: itensComVariacao.length,
      itens: itensComVariacao,
    });
  }

  const visiveisComIndice = conferencias.map((conf, idx) => ({
    conf,
    idx,
    ts: new Date(conf.criadoEm).getTime(),
  }));

  // Reordena do mais recente ao mais antigo para exibição agrupada por dia
  const cronologicaDesc = [...visiveisComIndice].sort((a, b) => {
    const dataA = obterDataIsoConferencia(a.conf);
    const dataB = obterDataIsoConferencia(b.conf);
    if (dataA !== dataB) {
      return dataB.localeCompare(dataA);
    }
    const aValido = Number.isFinite(a.ts);
    const bValido = Number.isFinite(b.ts);
    if (aValido && bValido && a.ts !== b.ts) {
      return b.ts - a.ts;
    }
    return a.idx - b.idx;
  });

  const mapaGrupos = new Map<string, GrupoConferenciaPorDia>();
  const gruposOrdenados: GrupoConferenciaPorDia[] = [];

  for (const { conf } of cronologicaDesc) {
    const reg = enriquecidosPorId.get(conf.id);
    if (!reg) continue;

    const dataIso = obterDataIsoConferencia(conf);
    let grupo = mapaGrupos.get(dataIso);
    if (!grupo) {
      grupo = {
        dataIso,
        rotuloData: formatarRotuloGrupoDataBr(dataIso, referenciaHoje),
        registros: [],
      };
      mapaGrupos.set(dataIso, grupo);
      gruposOrdenados.push(grupo);
    }
    grupo.registros.push(reg);
  }

  return gruposOrdenados;
}

const DIAS_SEMANA_CURTOS_BR = [
  'Dom.',
  'Seg.',
  'Ter.',
  'Qua.',
  'Qui.',
  'Sex.',
  'Sáb.',
] as const;

/**
 * Formata o cabeçalho do cartão consolidado do dia:
 * - Hoje: "Hoje, DD/MM/AAAA" (ex.: "Hoje, 03/12/2026")
 * - Demais datas: "Dia., DD/MM/AAAA" (ex.: "Qua., 02/12/2026")
 */
export function formatarRotuloDiaConsolidadoBr(
  isoOuYmd: string,
  referenciaHoje: Date = new Date()
): string {
  const diaYmd = diaLocalDeIso(isoOuYmd);
  const hojeYmd = dataLocalIso(referenciaHoje);
  const dataBr = formatarDataBr(diaYmd);

  if (diaYmd === hojeYmd) {
    return `Hoje, ${dataBr}`;
  }

  const [ano, mes, dia] = diaYmd.split('-').map(Number);
  const dt = new Date(ano || 2026, (mes || 1) - 1, dia || 1, 12, 0, 0);
  if (Number.isNaN(dt.getTime())) {
    return dataBr;
  }

  const diaSemana = DIAS_SEMANA_CURTOS_BR[dt.getDay()];
  return diaSemana ? `${diaSemana}, ${dataBr}` : dataBr;
}

/**
 * Determina o fluxo operacional do turno da contagem (exclusivamente 'manha' ou 'tarde'):
 * 1) prioriza o turno explícito do lote (normalizando eventuais valores legados);
 * 2) decodifica o marcador de turno persistido em criadoEm (TIMESTAMPTZ);
 * 3) infere pela hora local de criadoEm para registros sem marcador
 *    (Manhã: < 12h | Tarde: >= 12h).
 */
export function classificarTurnoConferencia(
  conf: Pick<HistoricoConferenciaVitrine, 'criadoEm'> & {
    turno?: TurnoConferenciaEntrada;
  }
): TurnoConferenciaVitrine {
  const turnoExplicito = normalizarTurnoConferencia(conf.turno);
  if (turnoExplicito) {
    return turnoExplicito;
  }

  const turnoTimestamp = extrairTurnoDeTimestampConferencia(conf.criadoEm);
  if (turnoTimestamp) {
    return turnoTimestamp;
  }

  const dt = new Date(conf.criadoEm);
  if (Number.isNaN(dt.getTime())) {
    return 'tarde';
  }

  return dt.getHours() < 12 ? 'manha' : 'tarde';
}

/**
 * Vincula o turno conhecido (marcador no timestamp, IDs salvos no dispositivo ou inventários
 * da sessão) e metadados locais (descrição) aos lotes de conferência sincronizados do Supabase,
 * preservando o turno ('manha' | 'tarde') mesmo após alternar entre perfis (gestao/balcao).
 */
export function vincularTurnosConhecidosConferencias(
  conferencias: ReadonlyArray<HistoricoConferenciaVitrine>,
  inventariosRecentes: ReadonlyArray<
    Omit<ReferenciaTurnoConferencia, 'turno'> & {
      turno: TurnoConferenciaEntrada;
    }
  > = []
): HistoricoConferenciaVitrine[] {
  if (conferencias.length === 0) {
    return [];
  }

  return conferencias.map((conf) => {
    if (
      conf.ajusteAvulso ||
      ehTimestampAjusteAvulsoVitrine(conf.criadoEm)
    ) {
      return { ...conf, ajusteAvulso: true, turno: undefined };
    }

    const turnoAtualNormalizado = normalizarTurnoConferencia(conf.turno);
    const turnoTimestamp = extrairTurnoDeTimestampConferencia(conf.criadoEm);

    // 1) Correspondência exata por ID da conferência no lote (recupera também descrição opcional)
    for (const inv of inventariosRecentes) {
      if (
        (inv.id && inv.id === conf.id) ||
        (inv.conferenciaIds && inv.conferenciaIds.includes(conf.id))
      ) {
        const turnoInv =
          turnoAtualNormalizado ??
          turnoTimestamp ??
          normalizarTurnoConferencia(inv.turno);
        return {
          ...conf,
          ...(turnoInv ? { turno: turnoInv } : {}),
          ...(!conf.descricao && inv.descricao
            ? { descricao: inv.descricao }
            : {}),
        };
      }
    }

    if (turnoAtualNormalizado) {
      return { ...conf, turno: turnoAtualNormalizado };
    }

    if (turnoTimestamp) {
      return { ...conf, turno: turnoTimestamp };
    }

    if (inventariosRecentes.length === 0) {
      return conf;
    }

    // 2) Correspondência por proximidade temporal na mesma data de referência
    const dataConf = obterDataIsoConferencia(conf);
    const tsConf = new Date(conf.criadoEm).getTime();
    if (!Number.isFinite(tsConf)) return conf;

    let melhorTurno: TurnoConferenciaVitrine | undefined;
    let melhorDescricao: string | undefined;
    let menorDiff = Number.POSITIVE_INFINITY;

    for (const inv of inventariosRecentes) {
      const dataInv = diaLocalDeIso(inv.dataReferencia);
      if (dataInv !== dataConf) continue;

      const tsInv = new Date(inv.registradoEm).getTime();
      if (!Number.isFinite(tsInv)) continue;

      const diff = Math.abs(tsConf - tsInv);
      if (diff <= JANELA_AGRUPAMENTO_LOTE_MS && diff < menorDiff) {
        menorDiff = diff;
        melhorTurno = normalizarTurnoConferencia(inv.turno);
        melhorDescricao = inv.descricao;
      }
    }

    return melhorTurno
      ? {
          ...conf,
          turno: melhorTurno,
          ...(!conf.descricao && melhorDescricao
            ? { descricao: melhorDescricao }
            : {}),
        }
      : conf;
  });
}

function extrairResponsaveisUnicos(
  registrosDesc: ReadonlyArray<RegistroConferenciaExibicao>
): ResponsavelDiaConferencia[] {
  const vistos = new Set<string>();
  const lista: ResponsavelDiaConferencia[] = [];

  for (const reg of registrosDesc) {
    const chave = reg.responsavelRotulo.trim().toLowerCase();
    if (!chave || vistos.has(chave)) continue;
    vistos.add(chave);
    lista.push({
      rotulo: reg.responsavelRotulo,
      tomPerfil: reg.tomPerfil,
    });
  }

  return lista;
}

/**
 * Consolida o histórico de conferências no modelo Dia + Turnos (1 cartão único por YYYY-MM-DD):
 * - Resumo Geral do Dia: saldo mais recente no dia, variação líquida (Delta) vs. encerramento
 *   do dia anterior e saída/consumo observado no dia (soma das reduções entre contagens, zero financeiro);
 * - Detalhamento nos 3 fluxos de turno (Abertura, Troca de Turno e Fechamento) com último horário,
 *   total de itens conferidos e chips com quantidade, unidade e Delta;
 * - Preserva precisão total de Delta e Saída mesmo quando um filtro de período estiver ativo.
 */
export function consolidarHistoricoPorDiaETurnos(
  conferencias: ReadonlyArray<HistoricoConferenciaVitrine>,
  referenciaHoje: Date = new Date(),
  historicoCompletoParaCalculo?: ReadonlyArray<HistoricoConferenciaVitrine>
): DiaConferenciaConsolidado[] {
  if (conferencias.length === 0) return [];

  const mapaConferenciasPorId = new Map<string, HistoricoConferenciaVitrine>();
  if (historicoCompletoParaCalculo && historicoCompletoParaCalculo.length > 0) {
    for (const conf of historicoCompletoParaCalculo) {
      mapaConferenciasPorId.set(conf.id, conf);
    }
  }
  for (const conf of conferencias) {
    mapaConferenciasPorId.set(conf.id, conf);
  }

  const idsVisiveis = new Set(conferencias.map((c) => c.id));
  const baseCompleta = Array.from(mapaConferenciasPorId.values());

  const baseComIndice = baseCompleta.map((conf, idx) => ({
    conf,
    idx,
    dataIso: obterDataIsoConferencia(conf),
    ts: new Date(conf.criadoEm).getTime(),
  }));

  // Ordena do dia/horário mais antigo ao mais recente para cálculo exato de Delta e Saída
  const cronologicaAsc = [...baseComIndice].sort((a, b) => {
    if (a.dataIso !== b.dataIso) {
      return a.dataIso.localeCompare(b.dataIso);
    }
    const aValido = Number.isFinite(a.ts);
    const bValido = Number.isFinite(b.ts);
    if (aValido && bValido && a.ts !== b.ts) {
      return a.ts - b.ts;
    }
    return b.idx - a.idx;
  });

  const lotesPorDiaAsc = new Map<
    string,
    Array<(typeof cronologicaAsc)[number]>
  >();
  for (const entrada of cronologicaAsc) {
    let lista = lotesPorDiaAsc.get(entrada.dataIso);
    if (!lista) {
      lista = [];
      lotesPorDiaAsc.set(entrada.dataIso, lista);
    }
    lista.push(entrada);
  }

  interface AcumuladorProdutoDia {
    produtoId: string;
    produtoNome: string;
    unidade: string;
    primeiroSaldoNoDia: number;
    ocorrenciasNoDia: number;
    saldoFinal: number;
    entradaObservada: number;
    saidaObservada: number;
  }

  interface AcumuladorProdutoTurno {
    produtoId: string;
    produtoNome: string;
    unidade: string;
    quantidadeDigitada: number;
    temBaseAnteriorAoTurno: boolean;
    saldoAntesDoTurno: number;
    primeiroSaldoNoTurno: number;
    ocorrenciasNoTurno: number;
  }

  const ultimoSaldoGlobalPorProduto = new Map<string, number>();
  const diasConsolidadosAsc: DiaConferenciaConsolidado[] = [];

  for (const [dataIso, entradasDiaAsc] of lotesPorDiaAsc.entries()) {
    const saldoEncerramentoDiaAnterior = new Map(ultimoSaldoGlobalPorProduto);
    const acumuladorProdutosDia = new Map<string, AcumuladorProdutoDia>();
    const acumuladorProdutosPorTurno: Record<
      TurnoConferenciaVitrine,
      Map<string, AcumuladorProdutoTurno>
    > = {
      manha: new Map(),
      tarde: new Map(),
    };
    const registrosVisiveisDiaAsc: RegistroConferenciaExibicao[] = [];
    const registrosVisiveisPorTurnoAsc: Record<
      TurnoConferenciaVitrine,
      RegistroConferenciaExibicao[]
    > = {
      manha: [],
      tarde: [],
    };

    for (const { conf } of entradasDiaAsc) {
      const ehAvulso =
        Boolean(conf.ajusteAvulso) ||
        ehTimestampAjusteAvulsoVitrine(conf.criadoEm);
      const turnoEfetivo = ehAvulso
        ? undefined
        : classificarTurnoConferencia(conf);
      const visivelNoFiltro = idsVisiveis.has(conf.id);

      const itensComVariacao: ItemConferenciaComVariacao[] = conf.itens.map(
        (item) => {
          const anterior = ultimoSaldoGlobalPorProduto.get(item.produtoId);
          const variacaoPontual =
            anterior === undefined ? null : item.quantidadeDigitada - anterior;
          const acrescimoObservado =
            variacaoPontual !== null && variacaoPontual > 0
              ? variacaoPontual
              : 0;
          const reducaoObservada =
            variacaoPontual !== null && variacaoPontual < 0
              ? Math.abs(variacaoPontual)
              : 0;

          if (visivelNoFiltro) {
            const atualDia = acumuladorProdutosDia.get(item.produtoId);
            if (atualDia) {
              atualDia.produtoNome = item.produtoNome;
              atualDia.unidade = item.unidade;
              atualDia.saldoFinal = item.quantidadeDigitada;
              atualDia.ocorrenciasNoDia += 1;
              atualDia.entradaObservada += acrescimoObservado;
              atualDia.saidaObservada += reducaoObservada;
            } else {
              acumuladorProdutosDia.set(item.produtoId, {
                produtoId: item.produtoId,
                produtoNome: item.produtoNome,
                unidade: item.unidade,
                primeiroSaldoNoDia: item.quantidadeDigitada,
                ocorrenciasNoDia: 1,
                saldoFinal: item.quantidadeDigitada,
                entradaObservada: acrescimoObservado,
                saidaObservada: reducaoObservada,
              });
            }

            if (turnoEfetivo) {
              const mapaTurno = acumuladorProdutosPorTurno[turnoEfetivo];
              const atualTurno = mapaTurno.get(item.produtoId);
              if (atualTurno) {
                atualTurno.produtoNome = item.produtoNome;
                atualTurno.unidade = item.unidade;
                atualTurno.quantidadeDigitada = item.quantidadeDigitada;
                atualTurno.ocorrenciasNoTurno += 1;
              } else {
                mapaTurno.set(item.produtoId, {
                  produtoId: item.produtoId,
                  produtoNome: item.produtoNome,
                  unidade: item.unidade,
                  quantidadeDigitada: item.quantidadeDigitada,
                  temBaseAnteriorAoTurno: anterior !== undefined,
                  saldoAntesDoTurno: anterior ?? 0,
                  primeiroSaldoNoTurno: item.quantidadeDigitada,
                  ocorrenciasNoTurno: 1,
                });
              }
            }
          }

          ultimoSaldoGlobalPorProduto.set(
            item.produtoId,
            item.quantidadeDigitada
          );

          return {
            ...item,
            variacao: variacaoPontual,
          };
        }
      );

      if (visivelNoFiltro) {
        const tomPerfil = classificarTomPerfilConferencia(
          conf.responsavelNome,
          conf.responsavelPapel
        );
        const regExibicao: RegistroConferenciaExibicao = {
          id: conf.id,
          usuarioId: conf.usuarioId,
          criadoEm: conf.criadoEm,
          horario: formatarHoraBr(conf.criadoEm),
          ...(turnoEfetivo ? { turno: turnoEfetivo } : {}),
          ...(conf.descricao ? { descricao: conf.descricao } : {}),
          responsavelNome: conf.responsavelNome,
          responsavelRotulo: formatarRotuloPerfilConferencia(
            conf.responsavelNome
          ),
          responsavelPapelRotulo: obterRotuloPapelConferencia(
            tomPerfil,
            conf.responsavelPapel
          ),
          tomPerfil,
          totalItens: itensComVariacao.length,
          itens: itensComVariacao,
        };
        registrosVisiveisDiaAsc.push(regExibicao);
        if (turnoEfetivo) {
          registrosVisiveisPorTurnoAsc[turnoEfetivo].push(regExibicao);
        }
      }
    }

    if (registrosVisiveisDiaAsc.length === 0) {
      continue;
    }

    const registrosDiaDesc = [...registrosVisiveisDiaAsc].reverse();
    const responsaveisDia = extrairResponsaveisUnicos(registrosDiaDesc);

    const resumoProdutos: ItemResumoDiaConferencia[] = Array.from(
      acumuladorProdutosDia.values()
    )
      .map((acc) => {
        const fechamentoAnterior = saldoEncerramentoDiaAnterior.get(
          acc.produtoId
        );
        const variacaoDia =
          fechamentoAnterior === undefined
            ? null
            : acc.saldoFinal - fechamentoAnterior;
        const movimentacaoLiquidaDia =
          variacaoDia !== null
            ? variacaoDia
            : acc.ocorrenciasNoDia > 1
            ? acc.saldoFinal - acc.primeiroSaldoNoDia
            : null;

        return {
          produtoId: acc.produtoId,
          produtoNome: acc.produtoNome,
          unidade: acc.unidade,
          saldoFinal: acc.saldoFinal,
          variacaoDia,
          entradaObservada: acc.entradaObservada,
          saidaObservada: acc.saidaObservada,
          movimentacaoLiquidaDia,
          zerado: acc.saldoFinal === 0,
        };
      })
      .sort((a, b) => a.produtoNome.localeCompare(b.produtoNome, 'pt-BR'));

    const turnos: ResumoTurnoDiaConferencia[] = ORDEM_TURNOS_CONFERENCIA.map(
      (turno) => {
        const regsTurnoAsc = registrosVisiveisPorTurnoAsc[turno];
        const regsTurnoDesc = [...regsTurnoAsc].reverse();
        const possuiRegistros = regsTurnoDesc.length > 0;
        const ultimoHorario = possuiRegistros
          ? regsTurnoDesc[0]?.horario ?? null
          : null;

        const itensTurno: ItemTurnoConferencia[] = Array.from(
          acumuladorProdutosPorTurno[turno].values()
        )
          .map((acc) => {
            const variacao = acc.temBaseAnteriorAoTurno
              ? acc.quantidadeDigitada - acc.saldoAntesDoTurno
              : acc.ocorrenciasNoTurno > 1
              ? acc.quantidadeDigitada - acc.primeiroSaldoNoTurno
              : null;

            return {
              produtoId: acc.produtoId,
              produtoNome: acc.produtoNome,
              unidade: acc.unidade,
              quantidadeDigitada: acc.quantidadeDigitada,
              variacao,
              zerado: acc.quantidadeDigitada === 0,
            };
          })
          .sort((a, b) => a.produtoNome.localeCompare(b.produtoNome, 'pt-BR'));

        return {
          turno,
          rotuloTurno: ROTULO_TURNO_CONFERENCIA[turno],
          possuiRegistros,
          totalCheckpoints: regsTurnoDesc.length,
          totalItensConferidos: itensTurno.length,
          ultimoHorario,
          responsaveis: extrairResponsaveisUnicos(regsTurnoDesc),
          itens: itensTurno,
          registros: regsTurnoDesc,
        };
      }
    );

    diasConsolidadosAsc.push({
      dataIso,
      rotuloData: formatarRotuloDiaConsolidadoBr(dataIso, referenciaHoje),
      totalCheckpoints: registrosDiaDesc.length,
      ultimoHorario: registrosDiaDesc[0]?.horario ?? '--:--',
      responsaveis: responsaveisDia,
      resumoResponsaveis: responsaveisDia.map((r) => r.rotulo).join(', '),
      resumoProdutos,
      turnos,
    });
  }

  return diasConsolidadosAsc.reverse();
}

export function filtrarApenasConferenciasFormaisDeTurno(
  conferencias: ReadonlyArray<HistoricoConferenciaVitrine>
): HistoricoConferenciaVitrine[] {
  return conferencias.filter(
    (conf) =>
      !conf.ajusteAvulso && !ehTimestampAjusteAvulsoVitrine(conf.criadoEm)
  );
}

/**
 * Sincroniza a data de referência selecionada na tela de Contagem quando ocorre
 * virada da meia-noite ou retorno de foco, avançando automaticamente apenas se o
 * usuário não tiver escolhido manualmente uma data retroativa.
 */
export function sincronizarDataReferenciaNaViradaDoDia(params: {
  dataSelecionadaAtual: string;
  ultimoHojeConhecido: string;
  novoHojeIso: string;
}): { novaDataReferencia: string; novoHojeConhecido: string } {
  const { dataSelecionadaAtual, ultimoHojeConhecido, novoHojeIso } = params;
  if (novoHojeIso === ultimoHojeConhecido) {
    return {
      novaDataReferencia: dataSelecionadaAtual,
      novoHojeConhecido: ultimoHojeConhecido,
    };
  }

  if (
    dataSelecionadaAtual === ultimoHojeConhecido ||
    dataSelecionadaAtual > novoHojeIso
  ) {
    return {
      novaDataReferencia: novoHojeIso,
      novoHojeConhecido: novoHojeIso,
    };
  }

  return {
    novaDataReferencia: dataSelecionadaAtual,
    novoHojeConhecido: novoHojeIso,
  };
}

// ============================================================================
// 4. FLUXO MOBILE EM 3 TELAS: SETORES, CÓDIGO DE BARRAS/QR, AJUSTE AUTOMÁTICO
//    (APENAS ENTRADAS E SAÍDAS) E SUGESTÃO DE ESTOQUE MÍNIMO
// ============================================================================

/**
 * Gera URL oficial do WhatsApp para envio direto da lista de pedido pelo celular.
 */
export function gerarUrlEnviarWhatsApp(texto: string): string {
  return `https://wa.me/?text=${encodeURIComponent(texto)}`;
}

/**
 * Retorna os setores com perfil de conferência diária (pães, salgados, lanches).
 */
export function obterSetoresGiroDiario(): CategoriaProdutoVitrine[] {
  return CATALOGO_SETORES_VITRINE.filter((s) => s.giroDiario).map((s) => s.id);
}

/**
 * Alterna a seleção de um setor na conferência multi-setor.
 * Se a lista atual estiver vazia (todos selecionados implicitamente), selecionar um setor foca nele;
 * caso contrário adiciona/remove preservando ao menos 1 setor selecionado quando removerUltimo=false.
 */
export function alternarSelecaoSetorConferencia(
  atuais: ReadonlyArray<CategoriaProdutoVitrine>,
  setor: CategoriaProdutoVitrine
): CategoriaProdutoVitrine[] {
  const todosIds = CATALOGO_SETORES_VITRINE.map((s) => s.id);
  const conjunto = new Set<CategoriaProdutoVitrine>(
    atuais.length === 0 ? todosIds : atuais
  );

  if (conjunto.size === todosIds.length && atuais.length === 0) {
    return [setor];
  }

  if (conjunto.has(setor)) {
    if (conjunto.size <= 1) {
      return Array.from(conjunto);
    }
    conjunto.delete(setor);
  } else {
    conjunto.add(setor);
  }

  return todosIds.filter((id) => conjunto.has(id));
}

/**
 * Filtra produtos por um ou mais setores selecionados (lista vazia retorna todos).
 */
export function filtrarProdutosPorSetores<
  T extends Pick<ProdutoSkina, 'categoria'>
>(
  produtos: ReadonlyArray<T>,
  setoresSelecionados: ReadonlyArray<CategoriaProdutoVitrine>
): T[] {
  if (setoresSelecionados.length === 0) {
    return [...produtos];
  }
  const permitidos = new Set(setoresSelecionados);
  return produtos.filter((p) => permitidos.has(p.categoria));
}

export interface GrupoProdutosPorSetor<T extends Pick<ProdutoSkina, 'categoria'>> {
  setor: ItemCatalogoSetorVitrine;
  itens: T[];
}

/**
 * Agrupa produtos respeitando a ordem operacional dos setores no catálogo.
 */
export function agruparProdutosPorSetor<
  T extends Pick<ProdutoSkina, 'categoria' | 'nome'>
>(produtos: ReadonlyArray<T>): Array<GrupoProdutosPorSetor<T>> {
  const mapa = new Map<CategoriaProdutoVitrine, T[]>();
  for (const item of produtos) {
    let bucket = mapa.get(item.categoria);
    if (!bucket) {
      bucket = [];
      mapa.set(item.categoria, bucket);
    }
    bucket.push(item);
  }

  const grupos: Array<GrupoProdutosPorSetor<T>> = [];
  for (const setor of CATALOGO_SETORES_VITRINE) {
    const itens = mapa.get(setor.id);
    if (itens && itens.length > 0) {
      grupos.push({
        setor,
        itens,
      });
    }
  }
  return grupos;
}

/**
 * Extrai o código de barras/referência limpo a partir de leituras de câmera (EAN, Code128, QR Code)
 * ou leitores USB/Bluetooth, aceitando texto puro, prefixo "VITRA:..." ou payload JSON {"codigo":"..."}.
 */
export function extrairCodigoLimpoDeLeitura(leituraBruta: string): string {
  const texto = leituraBruta.trim();
  if (!texto) return '';

  if (texto.startsWith('{') && texto.endsWith('}')) {
    try {
      const parsed = JSON.parse(texto) as {
        codigo?: unknown;
        codigoBarras?: unknown;
        codigoPdv?: unknown;
        ean?: unknown;
      };
      const candidato =
        parsed.codigo ?? parsed.codigoBarras ?? parsed.codigoPdv ?? parsed.ean;
      if (typeof candidato === 'string' || typeof candidato === 'number') {
        return String(candidato).trim();
      }
    } catch {
      // mantém texto bruto se não for JSON válido
    }
  }

  const matchPrefixo = texto.match(/^(?:vitra|produto|cod|ean)\s*[:=-]\s*(.+)$/i);
  if (matchPrefixo?.[1]) {
    return matchPrefixo[1].trim();
  }

  return texto;
}

export interface ResultadoBuscaCodigoConferencia {
  codigoExtraido: string;
  alertaCodigo99: boolean;
  produtoExato: ProdutoSkina | null;
  sugestoes: ProdutoSkina[];
}

/**
 * Localiza um produto para conferência via código de barras / QR Code / código de referência
 * ou busca textual, bloqueando o código genérico 99.
 */
export function localizarProdutoPorCodigoOuQr(
  produtos: ReadonlyArray<ProdutoSkina>,
  entradaBruta: string
): ResultadoBuscaCodigoConferencia {
  const codigoExtraido = extrairCodigoLimpoDeLeitura(entradaBruta);
  if (!codigoExtraido) {
    return {
      codigoExtraido: '',
      alertaCodigo99: false,
      produtoExato: null,
      sugestoes: [...produtos],
    };
  }

  const normalizado = codigoExtraido.toLowerCase();
  if (
    /^0*99$/.test(normalizado) ||
    normalizado.includes('cod 99') ||
    normalizado.includes('codigo 99')
  ) {
    return {
      codigoExtraido,
      alertaCodigo99: true,
      produtoExato: null,
      sugestoes: [],
    };
  }

  const semZerosEsquerda = /^\d+$/.test(normalizado)
    ? normalizado.replace(/^0+/, '') || '0'
    : null;

  const produtoExato =
    produtos.find((p) => {
      const pdv = p.codigoPdv.trim().toLowerCase();
      const barras = p.codigoBarras.trim().toLowerCase();
      if (p.id.toLowerCase() === normalizado) return true;
      if (pdv && pdv === normalizado) return true;
      if (barras && barras === normalizado) return true;
      if (semZerosEsquerda && /^\d+$/.test(pdv)) {
        const pdvSemZero = pdv.replace(/^0+/, '') || '0';
        if (pdvSemZero === semZerosEsquerda && normalizado.length >= pdv.length) {
          return true;
        }
      }
      if (semZerosEsquerda && barras && /^\d+$/.test(barras)) {
        const barrasSemZero = barras.replace(/^0+/, '') || '0';
        if (barrasSemZero === semZerosEsquerda) return true;
      }
      return false;
    }) ?? null;

  if (produtoExato) {
    return {
      codigoExtraido,
      alertaCodigo99: false,
      produtoExato,
      sugestoes: [produtoExato],
    };
  }

  const buscaTexto = buscarProdutosPreditivo([...produtos], codigoExtraido);
  return {
    codigoExtraido,
    alertaCodigo99: buscaTexto.alertaCodigo99,
    produtoExato: buscaTexto.matchExatoCodigoBarras,
    sugestoes: buscaTexto.resultados,
  };
}

export type TipoAjusteAutomaticoConferencia =
  | 'entrada'
  | 'saida'
  | 'sem_alteracao';

export interface AjusteAutomaticoConferencia {
  saldoAnterior: number;
  quantidadeContada: number;
  diferenca: number;
  tipoAjuste: TipoAjusteAutomaticoConferencia;
  quantidadeAjuste: number;
  rotuloCurto: string;
}

/**
 * Calcula o ajuste automático de estoque na conferência física (exclusivamente Entrada ou Saída):
 * - quantidadeContada > saldoAnterior -> Entrada (+diferenca)
 * - quantidadeContada < saldoAnterior -> Saída (-|diferenca|)
 * - quantidadeContada === saldoAnterior -> Sem diferença (0)
 */
export function calcularAjusteAutomaticoConferencia(
  saldoAnterior: number,
  quantidadeContada: number,
  unidade: string = 'un'
): AjusteAutomaticoConferencia {
  const anterior = Math.min(
    LIMITE_MAXIMO_QUANTIDADE_VITRINE,
    Math.max(0, Math.round(saldoAnterior))
  );
  const contado = Math.min(
    LIMITE_MAXIMO_QUANTIDADE_VITRINE,
    Math.max(0, Math.round(quantidadeContada))
  );
  const diferenca = contado - anterior;

  if (diferenca > 0) {
    return {
      saldoAnterior: anterior,
      quantidadeContada: contado,
      diferenca,
      tipoAjuste: 'entrada',
      quantidadeAjuste: diferenca,
      rotuloCurto: `Entrada +${diferenca} ${unidade}`,
    };
  }

  if (diferenca < 0) {
    const qtdSaida = Math.abs(diferenca);
    return {
      saldoAnterior: anterior,
      quantidadeContada: contado,
      diferenca,
      tipoAjuste: 'saida',
      quantidadeAjuste: qtdSaida,
      rotuloCurto: `Saída -${qtdSaida} ${unidade}`,
    };
  }

  return {
    saldoAnterior: anterior,
    quantidadeContada: contado,
    diferenca: 0,
    tipoAjuste: 'sem_alteracao',
    quantidadeAjuste: 0,
    rotuloCurto: 'Sem diferença',
  };
}

export interface ResumoAjustesLoteConferencia {
  totalConferidos: number;
  itensComEntrada: number;
  unidadesEntrada: number;
  itensComSaida: number;
  unidadesSaida: number;
  itensSemDiferenca: number;
}

/**
 * Consolida os totais de Entradas e Saídas automáticas de um lote de conferência.
 */
export function resumirAjustesAutomaticosLote(
  itens: ReadonlyArray<{ saldoAnterior: number; quantidadeContada: number }>
): ResumoAjustesLoteConferencia {
  let itensComEntrada = 0;
  let unidadesEntrada = 0;
  let itensComSaida = 0;
  let unidadesSaida = 0;
  let itensSemDiferenca = 0;

  for (const item of itens) {
    const ajuste = calcularAjusteAutomaticoConferencia(
      item.saldoAnterior,
      item.quantidadeContada
    );
    if (ajuste.tipoAjuste === 'entrada') {
      itensComEntrada += 1;
      unidadesEntrada += ajuste.quantidadeAjuste;
    } else if (ajuste.tipoAjuste === 'saida') {
      itensComSaida += 1;
      unidadesSaida += ajuste.quantidadeAjuste;
    } else {
      itensSemDiferenca += 1;
    }
  }

  return {
    totalConferidos: itens.length,
    itensComEntrada,
    unidadesEntrada,
    itensComSaida,
    unidadesSaida,
    itensSemDiferenca,
  };
}

export interface EquivalenciaCalculadaPaes {
  bandejas: number | null;
  unidades: number | null;
  pesoKg: number | null;
  textoFormatado: string;
}

/**
 * Calcula a equivalência completa de Pães (bandejas, unidades e quilogramas em pt-BR com 2 casas decimais)
 * exclusivamente para o setor de Pães ('forno' + 'producao_propria').
 * Para qualquer outro setor (Salgados, Lanches, Bolos/Doces, Frios, Bebidas, Outros), retorna sempre null.
 */
export function calcularEquivalenciaCompletaPaes(
  produto: Pick<
    ProdutoSkina,
    'categoria' | 'origem' | 'unidade' | 'quantidadeAtual' | 'equivalencia'
  >
): EquivalenciaCalculadaPaes | null {
  const origemEfetiva =
    produto.origem ?? obterOrigemPadraoPorSetor(produto.categoria);
  if (!permiteBandejaProducaoPaes(produto.categoria, origemEfetiva)) {
    return null;
  }

  const qtd = Math.max(0, Math.round(produto.quantidadeAtual));
  const capRaw = produto.equivalencia.capacidadeBandeja;
  const cap = capRaw !== null && capRaw !== undefined && capRaw >= 1 ? capRaw : null;
  const pesoRefRaw = produto.equivalencia.pesoReferenciaKg;
  const pesoRef =
    pesoRefRaw !== null && pesoRefRaw !== undefined && pesoRefRaw > 0
      ? pesoRefRaw
      : null;
  const basePeso: BasePesoReferenciaPaes =
    produto.equivalencia.basePesoReferencia === 'bdj' ? 'bdj' : 'un';

  let bandejas: number | null = null;
  let unidades: number | null = null;
  let pesoKg: number | null = null;

  if (produto.unidade === 'bdj') {
    bandejas = qtd;
    unidades = cap !== null ? qtd * cap : null;
    if (pesoRef !== null) {
      if (basePeso === 'bdj') {
        pesoKg = qtd * pesoRef;
      } else if (unidades !== null) {
        pesoKg = unidades * pesoRef;
      }
    }
  } else if (produto.unidade === 'kg') {
    pesoKg = qtd;
    if (pesoRef !== null) {
      if (basePeso === 'un') {
        unidades = Math.round(qtd / pesoRef);
        bandejas = cap !== null ? Number((unidades / cap).toFixed(1)) : null;
      } else {
        bandejas = Number((qtd / pesoRef).toFixed(1));
        unidades = cap !== null ? Math.round((qtd / pesoRef) * cap) : null;
      }
    }
  } else {
    unidades = qtd;
    bandejas = cap !== null ? Number((qtd / cap).toFixed(1)) : null;
    if (pesoRef !== null) {
      if (basePeso === 'un') {
        pesoKg = qtd * pesoRef;
      } else if (cap !== null) {
        pesoKg = (qtd / cap) * pesoRef;
      }
    }
  }

  if (cap === null && pesoRef === null) {
    return null;
  }

  const partes: string[] = [];
  if (bandejas !== null) {
    const bandejasFmt = Number.isInteger(bandejas)
      ? String(bandejas)
      : String(bandejas).replace('.', ',');
    partes.push(`${bandejasFmt} bdj`);
  }
  if (unidades !== null) {
    partes.push(`${unidades} un`);
  }
  if (pesoKg !== null) {
    partes.push(formatarPesoKgBr(pesoKg));
  }

  if (partes.length === 0) {
    return null;
  }

  return {
    bandejas,
    unidades,
    pesoKg,
    textoFormatado: partes.join(' · '),
  };
}

/**
 * Formata a equivalência operacional em bandejas, unidades e quilogramas (pt-BR com 2 casas decimais,
 * ex.: "6 bdj · 60 un · 3,00 kg") exclusivamente para produtos do setor de Pães.
 * Nos demais setores retorna sempre null.
 */
export function formatarEquivalenciaBandejaPaes(
  produto: Pick<
    ProdutoSkina,
    'categoria' | 'origem' | 'unidade' | 'quantidadeAtual' | 'equivalencia'
  >
): string | null {
  return calcularEquivalenciaCompletaPaes(produto)?.textoFormatado ?? null;
}

export interface ParametrosSugestaoEstoqueMinimo {
  produtoId?: string | null;
  categoria: CategoriaProdutoVitrine;
  estoqueIdeal: number;
  unidade?: UnidadeVitrine;
  capacidadeBandeja?: number | null;
  conferenciasHistoricas?: ReadonlyArray<HistoricoConferenciaVitrine>;
  movimentacoes?: ReadonlyArray<
    Pick<
      MovimentacaoVitrine,
      'produtoId' | 'tipo' | 'quantidadeUnidades' | 'dataReferencia'
    >
  >;
}

export interface ResultadoSugestaoEstoqueMinimo {
  minimoSugerido: number;
  origemCalculo: 'historico' | 'parametros_setor';
  mediaSaidaObservada: number | null;
  amostrasHistoricas: number;
  justificativa: string;
}

const PROPORCAO_MINIMO_POR_SETOR: Record<CategoriaProdutoVitrine, number> = {
  forno: 0.28,
  salgados: 0.32,
  tapioca_lanches: 0.3,
  confeitaria: 0.3,
  frios: 0.3,
  bebidas: 0.3,
  subprodutos: 0.25,
};

const COBERTURA_SAIDA_HISTORICA_POR_SETOR: Record<
  CategoriaProdutoVitrine,
  number
> = {
  forno: 0.4,
  salgados: 0.45,
  tapioca_lanches: 0.4,
  confeitaria: 0.45,
  frios: 0.5,
  bebidas: 0.5,
  subprodutos: 0.35,
};

/**
 * Sugere uma quantidade de estoque mínimo (0 <= minimoSugerido < estoqueIdeal) para cadastro/edição:
 * 1) Prioriza a média de saídas observadas nas conferências/movimentações históricas do produto;
 * 2) Na ausência de histórico de saídas, calcula a reserva de segurança pelos parâmetros do setor
 *    (giro diário, validade ~5 dias ou revenda) e capacidade de bandeja para pães.
 */
export function sugerirEstoqueMinimoProduto(
  params: ParametrosSugestaoEstoqueMinimo
): ResultadoSugestaoEstoqueMinimo {
  const ideal = Math.min(
    LIMITE_MAXIMO_QUANTIDADE_VITRINE,
    Math.max(1, Math.round(params.estoqueIdeal || 1))
  );
  const unidade = params.unidade ?? 'un';

  if (ideal <= 1) {
    return {
      minimoSugerido: 0,
      origemCalculo: 'parametros_setor',
      mediaSaidaObservada: null,
      amostrasHistoricas: 0,
      justificativa: 'Meta ideal igual a 1 exige mínimo 0.',
    };
  }

  const limiteMaximoMinimo = ideal - 1;
  const prodId = params.produtoId?.trim() || null;

  if (prodId) {
    const saidasPorDia = new Map<string, number>();

    if (
      params.conferenciasHistoricas &&
      params.conferenciasHistoricas.length > 1
    ) {
      const registrosProduto = params.conferenciasHistoricas
        .map((conf) => {
          const item = conf.itens.find((i) => i.produtoId === prodId);
          if (!item) return null;
          return {
            criadoEm: conf.criadoEm,
            ts: new Date(conf.criadoEm).getTime(),
            dia: diaLocalDeIso(conf.dataReferencia ?? conf.criadoEm),
            qtd: item.quantidadeDigitada,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null && Number.isFinite(x.ts))
        .sort((a, b) => a.ts - b.ts);

      for (let i = 1; i < registrosProduto.length; i += 1) {
        const anterior = registrosProduto[i - 1]!;
        const atual = registrosProduto[i]!;
        const reducao = anterior.qtd - atual.qtd;
        if (reducao > 0) {
          saidasPorDia.set(
            atual.dia,
            (saidasPorDia.get(atual.dia) ?? 0) + reducao
          );
        }
      }
    }

    if (saidasPorDia.size === 0 && params.movimentacoes) {
      for (const mov of params.movimentacoes) {
        if (mov.produtoId !== prodId) continue;
        if (mov.tipo === 'ajuste_contagem' && mov.quantidadeUnidades < 0) {
          const saida = Math.abs(mov.quantidadeUnidades);
          saidasPorDia.set(
            mov.dataReferencia,
            (saidasPorDia.get(mov.dataReferencia) ?? 0) + saida
          );
        } else if (mov.tipo === 'reposicao' && mov.quantidadeUnidades > 0) {
          saidasPorDia.set(
            mov.dataReferencia,
            (saidasPorDia.get(mov.dataReferencia) ?? 0) + mov.quantidadeUnidades
          );
        }
      }
    }

    if (saidasPorDia.size > 0) {
      const valoresSaida = Array.from(saidasPorDia.values());
      const somaSaidas = valoresSaida.reduce((acc, v) => acc + v, 0);
      const mediaSaida = somaSaidas / valoresSaida.length;
      const fatorCobertura =
        COBERTURA_SAIDA_HISTORICA_POR_SETOR[params.categoria] ?? 0.4;
      const brutoHistorico = Math.round(mediaSaida * fatorCobertura);
      const minimoSugerido = Math.min(
        limiteMaximoMinimo,
        Math.max(1, brutoHistorico)
      );
      const mediaArredondada = Math.round(mediaSaida * 10) / 10;

      return {
        minimoSugerido,
        origemCalculo: 'historico',
        mediaSaidaObservada: mediaArredondada,
        amostrasHistoricas: valoresSaida.length,
        justificativa: `Baseado nas movimentações históricas (média de giro de ${String(
          mediaArredondada
        ).replace('.', ',')} ${unidade} em ${valoresSaida.length} ${
          valoresSaida.length === 1 ? 'dia' : 'dias'
        }).`,
      };
    }
  }

  const proporcao = PROPORCAO_MINIMO_POR_SETOR[params.categoria] ?? 0.3;
  let candidato = Math.round(ideal * proporcao);

  const capBandeja =
    params.capacidadeBandeja !== null &&
    params.capacidadeBandeja !== undefined &&
    params.capacidadeBandeja >= 1
      ? Math.round(params.capacidadeBandeja)
      : null;

  if (
    params.categoria === 'forno' &&
    unidade === 'un' &&
    capBandeja !== null &&
    ideal >= capBandeja * 2
  ) {
    candidato = Math.max(candidato, capBandeja);
  }

  const minimoSugerido = Math.min(
    limiteMaximoMinimo,
    Math.max(1, candidato)
  );
  const rotuloSetor = ROTULO_CURTO_SETOR_VITRINE[params.categoria];
  const pct = Math.round(proporcao * 100);

  return {
    minimoSugerido,
    origemCalculo: 'parametros_setor',
    mediaSaidaObservada: null,
    amostrasHistoricas: 0,
    justificativa: `Sugerido para ${rotuloSetor} (~${pct}% da meta ideal conforme giro do setor).`,
  };
}

// ============================================================================
// 5. INDICADORES DE VALIDADE/TEMPO, BALANÇO DE TERCEIRIZADOS, PICOS DE
//    FABRICAÇÃO E FORMATAÇÃO DE MOVIMENTAÇÕES (SEM CONTROLE DE DESCARTE)
// ============================================================================

export interface MovimentacaoResumoDiaFormatada {
  entradaTexto: string | null;
  saidaTexto: string | null;
  neutroTexto: string | null;
  textoCombinado: string;
}

/**
 * Formata a coluna de Movimentação (+ entrada / - saída) do resumo consolidado do dia
 * com alinhamento numérico limpo para leitura em tela de celular.
 */
export function formatarMovimentacaoResumoDia(
  item: Pick<
    ItemResumoDiaConferencia,
    'unidade' | 'entradaObservada' | 'saidaObservada' | 'movimentacaoLiquidaDia'
  >
): MovimentacaoResumoDiaFormatada {
  const temEntrada = item.entradaObservada > 0;
  const temSaida = item.saidaObservada > 0;

  const entradaTexto = temEntrada ? `+${item.entradaObservada}` : null;
  const saidaTexto = temSaida ? `-${item.saidaObservada}` : null;

  if (temEntrada && temSaida) {
    return {
      entradaTexto,
      saidaTexto,
      neutroTexto: null,
      textoCombinado: `+${item.entradaObservada} / -${item.saidaObservada} ${item.unidade}`,
    };
  }

  if (temEntrada) {
    return {
      entradaTexto,
      saidaTexto: null,
      neutroTexto: null,
      textoCombinado: `+${item.entradaObservada} ${item.unidade}`,
    };
  }

  if (temSaida) {
    return {
      entradaTexto: null,
      saidaTexto,
      neutroTexto: null,
      textoCombinado: `-${item.saidaObservada} ${item.unidade}`,
    };
  }

  if (item.movimentacaoLiquidaDia === 0) {
    return {
      entradaTexto: null,
      saidaTexto: null,
      neutroTexto: `0 ${item.unidade}`,
      textoCombinado: `0 ${item.unidade}`,
    };
  }

  return {
    entradaTexto: null,
    saidaTexto: null,
    neutroTexto: '—',
    textoCombinado: '—',
  };
}

export type NivelTempoFrescorVitrine =
  | 'fresco'
  | 'revisar_turno'
  | 'longa_duracao';

export interface IndicadorValidadeTempoProduto {
  validadeReferenciaDias: number;
  giroDiario: boolean;
  rotuloValidade: string;
  rotuloTempoDesdeAtualizacao: string | null;
  horasDesdeAtualizacao: number | null;
  nivelFrescor: NivelTempoFrescorVitrine;
  exigeConferenciaFrescor: boolean;
}

/**
 * Gera indicadores operacionais de validade de referência e tempo decorrido desde
 * a última leitura/atualização da vitrine (sem módulo de descarte ou perdas).
 */
export function obterIndicadorValidadeTempoProduto(
  produto: Pick<
    ProdutoSkina,
    'categoria' | 'quantidadeAtual' | 'atualizadoEm' | 'equivalencia'
  >,
  referenciaAgora: Date = new Date()
): IndicadorValidadeTempoProduto {
  const setorInfo =
    CATALOGO_SETORES_VITRINE.find((s) => s.id === produto.categoria) ??
    CATALOGO_SETORES_VITRINE[0]!;
  const giroDiario = setorInfo.giroDiario;
  const validadeReferenciaDias = Math.max(
    1,
    Math.round(
      produto.equivalencia?.validadeDias ?? setorInfo.validadeReferenciaDias
    )
  );

  let rotuloValidade: string;
  if (produto.categoria === 'forno') {
    rotuloValidade = 'Giro diário';
  } else if (produto.categoria === 'salgados') {
    rotuloValidade = 'Estufa · Giro do turno';
  } else if (produto.categoria === 'tapioca_lanches') {
    rotuloValidade = 'Preparo diário · 24h';
  } else if (validadeReferenciaDias <= 15) {
    rotuloValidade = `Validade ref. ~${validadeReferenciaDias}d`;
  } else {
    rotuloValidade = 'Longa validade';
  }

  let horasDesdeAtualizacao: number | null = null;
  let rotuloTempoDesdeAtualizacao: string | null = null;

  const tsAtualizado = new Date(produto.atualizadoEm).getTime();
  const tsAgora = referenciaAgora.getTime();
  if (Number.isFinite(tsAtualizado) && Number.isFinite(tsAgora)) {
    const diffMs = Math.max(0, tsAgora - tsAtualizado);
    const minutos = Math.floor(diffMs / 60_000);
    horasDesdeAtualizacao = Number((diffMs / 3_600_000).toFixed(1));

    if (minutos < 5) {
      rotuloTempoDesdeAtualizacao = 'agora';
    } else if (minutos < 60) {
      rotuloTempoDesdeAtualizacao = `há ${minutos} min`;
    } else if (minutos < 1440) {
      rotuloTempoDesdeAtualizacao = `há ${Math.floor(minutos / 60)}h`;
    } else {
      rotuloTempoDesdeAtualizacao = `há ${Math.floor(minutos / 1440)}d`;
    }
  }

  const temSaldo = Math.round(produto.quantidadeAtual) > 0;
  const exigeConferenciaFrescor =
    temSaldo &&
    horasDesdeAtualizacao !== null &&
    ((giroDiario && horasDesdeAtualizacao >= 4) ||
      (!giroDiario &&
        validadeReferenciaDias <= 15 &&
        horasDesdeAtualizacao >= Math.max(1, validadeReferenciaDias - 1) * 24));

  const nivelFrescor: NivelTempoFrescorVitrine = exigeConferenciaFrescor
    ? 'revisar_turno'
    : validadeReferenciaDias > 15
    ? 'longa_duracao'
    : 'fresco';

  return {
    validadeReferenciaDias,
    giroDiario,
    rotuloValidade,
    rotuloTempoDesdeAtualizacao,
    horasDesdeAtualizacao,
    nivelFrescor,
    exigeConferenciaFrescor,
  };
}

/**
 * Retorna os setores com produtos terceirizados (por padrão ['salgados']).
 */
export function obterSetoresTerceirizados(
  produtos?: ReadonlyArray<Pick<ProdutoSkina, 'categoria' | 'origem'>>
): CategoriaProdutoVitrine[] {
  if (!produtos || produtos.length === 0) {
    return ['salgados'];
  }
  const conjunto = new Set<CategoriaProdutoVitrine>();
  for (const p of produtos) {
    const origemEfetiva = p.origem ?? obterOrigemPadraoPorSetor(p.categoria);
    if (origemEfetiva === 'terceirizado') {
      conjunto.add(p.categoria);
    }
  }
  return conjunto.size > 0 ? Array.from(conjunto) : ['salgados'];
}

export interface ItemBalancoTerceirizado {
  produtoId: string;
  nome: string;
  unidade: UnidadeVitrine;
  saldoAtual: number;
  estoqueMinimo: number;
  estoqueIdeal: number;
  entradasHoje: number;
  saidasHoje: number;
  emAlerta: boolean;
}

export interface ResumoBalancoTerceirizados {
  aplicavel: boolean;
  totalProdutos: number;
  saldoAtualTotal: number;
  metaIdealTotal: number;
  entradasHoje: number;
  saidasHoje: number;
  itensEmAlerta: number;
  itens: ItemBalancoTerceirizado[];
}

/**
 * Consolida o balanço físico dos produtos terceirizados (ex.: salgados de fornecedor externo)
 * exibindo saldo em vitrine, entradas, saídas observadas no dia e itens em alerta (zero dados financeiros).
 */
export function calcularResumoBalancoTerceirizados(params: {
  produtos: ReadonlyArray<ProdutoSkina>;
  conferencias?: ReadonlyArray<HistoricoConferenciaVitrine>;
  referenciaHoje?: Date;
}): ResumoBalancoTerceirizados {
  const referenciaHoje = params.referenciaHoje ?? new Date();
  const hojeYmd = dataLocalIso(referenciaHoje);

  const terceirizados = params.produtos.filter(
    (p) => (p.origem ?? obterOrigemPadraoPorSetor(p.categoria)) === 'terceirizado'
  );

  if (terceirizados.length === 0) {
    return {
      aplicavel: false,
      totalProdutos: 0,
      saldoAtualTotal: 0,
      metaIdealTotal: 0,
      entradasHoje: 0,
      saidasHoje: 0,
      itensEmAlerta: 0,
      itens: [],
    };
  }

  const mapaResumoHoje = new Map<string, ItemResumoDiaConferencia>();
  if (params.conferencias && params.conferencias.length > 0) {
    const consolidados = consolidarHistoricoPorDiaETurnos(
      params.conferencias,
      referenciaHoje,
      params.conferencias
    );
    const diaHoje = consolidados.find((d) => d.dataIso === hojeYmd);
    if (diaHoje) {
      for (const item of diaHoje.resumoProdutos) {
        mapaResumoHoje.set(item.produtoId, item);
      }
    }
  }

  let saldoAtualTotal = 0;
  let metaIdealTotal = 0;
  let entradasHoje = 0;
  let saidasHoje = 0;
  let itensEmAlerta = 0;

  const itens: ItemBalancoTerceirizado[] = terceirizados.map((p) => {
    const resumo = mapaResumoHoje.get(p.id);
    const ent = resumo?.entradaObservada ?? 0;
    const sai = resumo?.saidaObservada ?? 0;
    const saldo = Math.max(0, Math.round(p.quantidadeAtual));
    const ideal = Math.max(1, Math.round(p.estoqueIdeal));
    const emAlerta =
      saldo <= p.estoqueMinimo || Boolean(p.solicitacaoReposicaoAberta);

    saldoAtualTotal += saldo;
    metaIdealTotal += ideal;
    entradasHoje += ent;
    saidasHoje += sai;
    if (emAlerta) itensEmAlerta += 1;

    return {
      produtoId: p.id,
      nome: p.nome,
      unidade: p.unidade,
      saldoAtual: saldo,
      estoqueMinimo: p.estoqueMinimo,
      estoqueIdeal: ideal,
      entradasHoje: ent,
      saidasHoje: sai,
      emAlerta,
    };
  });

  return {
    aplicavel: true,
    totalProdutos: itens.length,
    saldoAtualTotal,
    metaIdealTotal,
    entradasHoje,
    saidasHoje,
    itensEmAlerta,
    itens,
  };
}

export interface IndicadorPicoFabricacaoProduto {
  janelasReferencia: string;
  emHorarioDePico: boolean;
  prePico: boolean;
  rotuloCurto: string;
}

/**
 * Retorna o indicador de pico de fabricação / fornada exclusivamente quando aplicável
 * (produtos de produção própria como pães, lanches e confeitaria; retorna null para revenda e terceirizados).
 */
export function obterIndicadorPicoFabricacaoProduto(
  produto: Pick<ProdutoSkina, 'categoria' | 'origem'>,
  referenciaAgora: Date = new Date()
): IndicadorPicoFabricacaoProduto | null {
  const origemEfetiva =
    produto.origem ?? obterOrigemPadraoPorSetor(produto.categoria);
  if (origemEfetiva !== 'producao_propria') {
    return null;
  }

  const hora = referenciaAgora.getHours();

  if (produto.categoria === 'forno') {
    const emPicoManha = hora >= 6 && hora < 9;
    const emPicoTarde = hora >= 15 && hora < 18;
    const emHorarioDePico = emPicoManha || emPicoTarde;
    const prePico = hora === 5 || hora === 14;
    return {
      janelasReferencia: '06h–09h · 15h–18h',
      emHorarioDePico,
      prePico,
      rotuloCurto: emHorarioDePico
        ? emPicoManha
          ? 'Pico fornada manhã (06h–09h)'
          : 'Pico fornada tarde (15h–18h)'
        : prePico
        ? 'Pré-pico de fornada'
        : 'Fornadas: 06h–09h · 15h–18h',
    };
  }

  if (produto.categoria === 'tapioca_lanches') {
    const emHorarioDePico = (hora >= 7 && hora < 10) || (hora >= 16 && hora < 19);
    const prePico = hora === 6 || hora === 15;
    return {
      janelasReferencia: '07h–10h · 16h–19h',
      emHorarioDePico,
      prePico,
      rotuloCurto: emHorarioDePico
        ? 'Em pico de preparo'
        : 'Picos preparo: 07h–10h · 16h–19h',
    };
  }

  if (produto.categoria === 'confeitaria') {
    const emHorarioDePico = hora >= 7 && hora < 11;
    return {
      janelasReferencia: '07h–11h',
      emHorarioDePico,
      prePico: hora === 6,
      rotuloCurto: emHorarioDePico
        ? 'Produção matinal ativa'
        : 'Produção matinal: 07h–11h',
    };
  }

  return {
    janelasReferencia: '07h–10h',
    emHorarioDePico: hora >= 7 && hora < 10,
    prePico: false,
    rotuloCurto: 'Produção própria',
  };
}

export interface ResumoPicosFabricacaoVitrine {
  aplicavel: boolean;
  totalProdutosProprios: number;
  emHorarioDePicoAgora: boolean;
  rotuloJanelaAtual: string;
  turnoMaiorGiroObservado: TurnoConferenciaVitrine | null;
  rotuloTurnoMaiorGiro: string | null;
  itensAbaixoMeta: number;
  faltantePaesUnidades: number;
  bandejasPaesSugeridas: number;
}

/**
 * Resume os picos de fabricação para itens de produção própria, combinando a janela horária
 * de fornadas da padaria com o turno de maior giro observado no histórico de conferências.
 */
export function calcularResumoPicosFabricacao(params: {
  produtos: ReadonlyArray<ProdutoSkina>;
  conferencias?: ReadonlyArray<HistoricoConferenciaVitrine>;
  referenciaAgora?: Date;
}): ResumoPicosFabricacaoVitrine {
  const referenciaAgora = params.referenciaAgora ?? new Date();
  const proprios = params.produtos.filter(
    (p) =>
      p.categoria === 'forno' &&
      (p.origem ?? obterOrigemPadraoPorSetor(p.categoria)) === 'producao_propria'
  );

  if (proprios.length === 0) {
    return {
      aplicavel: false,
      totalProdutosProprios: 0,
      emHorarioDePicoAgora: false,
      rotuloJanelaAtual: '',
      turnoMaiorGiroObservado: null,
      rotuloTurnoMaiorGiro: null,
      itensAbaixoMeta: 0,
      faltantePaesUnidades: 0,
      bandejasPaesSugeridas: 0,
    };
  }

  const idsProprios = new Set(proprios.map((p) => p.id));
  const hora = referenciaAgora.getHours();
  const emPicoManha = hora >= 6 && hora < 9;
  const emPicoTarde = hora >= 15 && hora < 18;
  const emHorarioDePicoAgora = emPicoManha || emPicoTarde;

  const rotuloJanelaAtual = emPicoManha
    ? 'Pico de fornada da manhã (06h–09h)'
    : emPicoTarde
    ? 'Pico de fornada da tarde (15h–18h)'
    : hora < 6
    ? 'Próximo pico: Manhã (06h–09h)'
    : hora < 15
    ? 'Próximo pico: Tarde (15h–18h)'
    : 'Picos diários: 06h–09h e 15h–18h';

  let itensAbaixoMeta = 0;
  let faltantePaesUnidades = 0;
  let bandejasPaesSugeridas = 0;

  for (const p of proprios) {
    const saldo = Math.max(0, Math.round(p.quantidadeAtual));
    const ideal = Math.max(1, Math.round(p.estoqueIdeal));
    if (saldo < ideal) {
      itensAbaixoMeta += 1;
      if (p.categoria === 'forno') {
        const falta = ideal - saldo;
        const cap = p.equivalencia.capacidadeBandeja;
        if (p.unidade === 'bdj') {
          bandejasPaesSugeridas += falta;
          faltantePaesUnidades += falta * (cap && cap >= 1 ? cap : PADRAO_LOJA_CAPACIDADE_BANDEJA_PAES);
        } else {
          faltantePaesUnidades += falta;
          const capBase = cap && cap >= 1 ? cap : PADRAO_LOJA_CAPACIDADE_BANDEJA_PAES;
          bandejasPaesSugeridas += Number((falta / capBase).toFixed(1));
        }
      }
    }
  }

  bandejasPaesSugeridas = Number(bandejasPaesSugeridas.toFixed(1));

  let turnoMaiorGiroObservado: TurnoConferenciaVitrine | null = null;
  if (params.conferencias && params.conferencias.length > 0) {
    const dias = consolidarHistoricoPorDiaETurnos(
      params.conferencias,
      referenciaAgora,
      params.conferencias
    );
    const giroPorTurno: Record<TurnoConferenciaVitrine, number> = {
      manha: 0,
      tarde: 0,
    };
    for (const dia of dias) {
      for (const t of dia.turnos) {
        if (!t.possuiRegistros) continue;
        for (const item of t.itens) {
          if (!idsProprios.has(item.produtoId)) continue;
          if (item.variacao !== null && item.variacao !== 0) {
            giroPorTurno[t.turno] += Math.abs(item.variacao);
          }
        }
      }
    }

    let maiorGiro = 0;
    for (const turno of ORDEM_TURNOS_CONFERENCIA) {
      if (giroPorTurno[turno] > maiorGiro) {
        maiorGiro = giroPorTurno[turno];
        turnoMaiorGiroObservado = turno;
      }
    }
  }

  return {
    aplicavel: true,
    totalProdutosProprios: proprios.length,
    emHorarioDePicoAgora,
    rotuloJanelaAtual,
    turnoMaiorGiroObservado,
    rotuloTurnoMaiorGiro: turnoMaiorGiroObservado
      ? ROTULO_TURNO_CONFERENCIA[turnoMaiorGiroObservado]
      : null,
    itensAbaixoMeta,
    faltantePaesUnidades,
    bandejasPaesSugeridas,
  };
}

// ============================================================================
// 6. ACESSIBILIDADE VISUAL (GESTÃO E EQUIPE BALCÃO)
// ============================================================================

export interface EstadoAcessibilidadeVisualGestao {
  ehPerfilGestao: boolean;
  exibirControleFonte: boolean;
  fonteGrandeAtiva: boolean;
  altoContrasteAtivo: boolean;
  tamanhoFontePadraoPx: number;
  tamanhoFontePx: number;
}

export const TAMANHO_FONTE_GESTAO_MINIMO = 16;
export const TAMANHO_FONTE_GESTAO_MAXIMO = 22;
export const TAMANHO_FONTE_GESTAO_PADRAO = 18;
export const TAMANHO_FONTE_BALCAO_PADRAO = 16;

export function limitarTamanhoFonteGestao(tamanho: number): number {
  if (!Number.isFinite(tamanho)) return TAMANHO_FONTE_GESTAO_PADRAO;
  return Math.min(
    TAMANHO_FONTE_GESTAO_MAXIMO,
    Math.max(TAMANHO_FONTE_GESTAO_MINIMO, Math.round(tamanho))
  );
}

/**
 * Disponibiliza o controlo de escala de fonte e leitura/contraste para Gestão e Equipe Balcão:
 * - Gestão inicia com escala maior por padrão (18px) e alto contraste ativo;
 * - Equipe Balcão inicia na escala padrão (16px) com possibilidade de ajuste rápido.
 */
export function obterEstadoAcessibilidadeVisual(
  papel?: PapelUsuario | null,
  tamanhoFonte?: number,
  altoContraste?: boolean
): EstadoAcessibilidadeVisualGestao {
  const ehPerfilGestao = papel === 'gestao';
  const possuiPerfil = Boolean(papel);
  const tamanhoFontePadraoPx = ehPerfilGestao
    ? TAMANHO_FONTE_GESTAO_PADRAO
    : TAMANHO_FONTE_BALCAO_PADRAO;
  const tamanhoFontePx = limitarTamanhoFonteGestao(
    tamanhoFonte ?? tamanhoFontePadraoPx
  );
  const altoContrasteAtivo =
    possuiPerfil && (altoContraste ?? ehPerfilGestao);
  const fonteGrandeAtiva =
    possuiPerfil &&
    (tamanhoFontePx > TAMANHO_FONTE_BALCAO_PADRAO || altoContrasteAtivo);

  return {
    ehPerfilGestao,
    exibirControleFonte: possuiPerfil,
    fonteGrandeAtiva,
    altoContrasteAtivo,
    tamanhoFontePadraoPx,
    tamanhoFontePx,
  };
}

// ============================================================================
// 7. NOTIFICAÇÕES NATIVAS RICAS, DEEP LINK DE PRODUTO/BALANÇO E LEMBRETES
//    PROGRAMADOS DE CONTAGEM (09:00 MANHÃ E 15:00 TARDE)
// ============================================================================

export const ICONE_NOTIFICACAO_VITRA = '/pwa-192x192.png';
export const BADGE_MONOCROMATICO_NOTIFICACAO_VITRA = '/pwa-badge-96x96.png';

export type GravidadeNotificacaoVitrine = 'atencao' | 'critico' | 'zerado';

export interface AcaoRapidaNotificacaoVitra {
  action: string;
  title: string;
}

export interface DadosDeepLinkNotificacaoVitra {
  tipo: 'alerta_item' | 'lembrete_contagem' | 'pos_balanco';
  abaDestino: 'vitrine' | 'contagem';
  aba: 'vitrine' | 'contagem';
  urlDestino: string;
  produtoId?: string;
  alertaId?: string | null;
  setor?: CategoriaProdutoVitrine | null;
  turno?: TurnoConferenciaVitrine;
  gravidade?: GravidadeNotificacaoVitrine;
}

export interface PayloadNotificacaoNativaVitra {
  titulo: string;
  corpo: string;
  tag: string;
  icon: string;
  badge: string;
  gravidade: GravidadeNotificacaoVitrine;
  nivelGravidadeNumerico: 1 | 2 | 3;
  renotify: boolean;
  actions: AcaoRapidaNotificacaoVitra[];
  data: DadosDeepLinkNotificacaoVitra;
}

export interface EntradaNotificacaoRicaProduto extends ItemNotificacaoAlertaInput {
  alertaId?: string | null;
  equivalencia?: ProdutoSkina['equivalencia'];
}

export function classificarGravidadeNotificacaoVitrine(
  saldoAtual: number,
  estoqueMinimo: number,
  nivel?: NivelAlertaDb | null
): { gravidade: GravidadeNotificacaoVitrine; nivelNumerico: 1 | 2 | 3 } {
  const saldo = Math.max(0, Math.round(saldoAtual));
  const minimo = Math.max(0, Math.round(estoqueMinimo));
  if (saldo === 0) {
    return { gravidade: 'zerado', nivelNumerico: 3 };
  }
  if (saldo <= minimo || nivel === 'critico') {
    return { gravidade: 'critico', nivelNumerico: 2 };
  }
  return { gravidade: 'atencao', nivelNumerico: 1 };
}

/**
 * Gera o payload completo e visualmente escaneável para Web Notifications / Service Worker:
 * - Título direto com prioridade visual: 🔴 Item zerado | 🟠 Reposição urgente | 🟡 Atenção na vitrine;
 * - Corpo escaneável: Setor · Saldo atual (com equivalência bdj/un/kg APENAS para Pães de produção própria)
 *   · Sugestão de reposição limitada à margem até o teto 120 · Chamada para ação;
 * - Tag única por produto (`vitra-alerta-<id>`), `renotify: true` ao subir de gravidade
 *   (Atenção -> Crítico -> Zerado), `badge` monocromático Android, `actions` ("Ver item") e `data` para Deep Link.
 */
export function montarPayloadNotificacaoRicaAlerta(
  item: EntradaNotificacaoRicaProduto,
  opcoes?: {
    nivel?: NivelAlertaDb | null;
    alertaId?: string | null;
    gravidadeAnteriorNumerica?: number | null;
  }
): PayloadNotificacaoNativaVitra {
  const saldo = Math.min(
    LIMITE_MAXIMO_QUANTIDADE_VITRINE,
    Math.max(0, Math.round(item.saldo ?? item.quantidadeAtual ?? 0))
  );
  const minimo = Math.max(0, Math.round(item.estoqueMinimo));
  const ideal = Math.min(
    LIMITE_MAXIMO_QUANTIDADE_VITRINE,
    Math.max(1, Math.round(item.estoqueIdeal))
  );
  const nivelEfetivo = opcoes?.nivel ?? item.nivelAlertaAberto ?? null;

  const { gravidade, nivelNumerico } = classificarGravidadeNotificacaoVitrine(
    saldo,
    minimo,
    nivelEfetivo
  );

  const titulo =
    gravidade === 'zerado'
      ? `🔴 Item zerado: ${item.nome}`
      : gravidade === 'critico'
      ? `🟠 Reposição urgente: ${item.nome}`
      : `🟡 Atenção na vitrine: ${item.nome}`;

  const setorCurto =
    item.setorLabel?.trim() || ROTULO_CURTO_SETOR_VITRINE[item.categoria];

  const equivalenciaPaes = item.equivalencia
    ? formatarEquivalenciaBandejaPaes({
        categoria: item.categoria,
        origem: item.origem,
        unidade: item.unidade,
        quantidadeAtual: saldo,
        equivalencia: item.equivalencia,
      })
    : null;

  const textoSaldo = equivalenciaPaes
    ? `${saldo} ${item.unidade} (${equivalenciaPaes})`
    : `${saldo} ${item.unidade}`;

  const margemAteTeto = Math.max(0, LIMITE_MAXIMO_QUANTIDADE_VITRINE - saldo);
  const faltanteParaMeta = ideal - saldo;
  const lotePadrao = Math.max(1, Math.round(item.loteReposicaoPadrao ?? 1));
  const qtdBrutaSugerida =
    item.sugestaoReposicao !== undefined
      ? Math.max(1, Math.round(item.sugestaoReposicao))
      : faltanteParaMeta > 0
      ? faltanteParaMeta
      : lotePadrao;
  const qtdSugeridaTeto = Math.min(margemAteTeto, qtdBrutaSugerida);

  const textoSugestao =
    margemAteTeto <= 0
      ? `No teto (${LIMITE_MAXIMO_QUANTIDADE_VITRINE} ${item.unidade})`
      : faltanteParaMeta <= 0 && item.sugestaoReposicao === undefined
      ? `Pedido manual (+${qtdSugeridaTeto} ${item.unidade})`
      : `Repor +${qtdSugeridaTeto} ${item.unidade}`;

  const corpo = `Setor: ${setorCurto} · Saldo: ${textoSaldo} · ${textoSugestao} · Toque para abrir o item`;

  const produtoId = item.id?.trim() || '';
  const alertaId = opcoes?.alertaId ?? item.alertaId ?? null;
  const parametrosUrl = new URLSearchParams();
  if (produtoId) {
    parametrosUrl.set('alertaItem', produtoId);
    if (alertaId) parametrosUrl.set('alertaId', alertaId);
  }
  const urlDestino = produtoId ? `/?${parametrosUrl.toString()}` : '/';
  const tag = produtoId ? `vitra-alerta-${produtoId}` : 'vitra-reposicao';

  const gravidadeAnterior = opcoes?.gravidadeAnteriorNumerica ?? null;
  const subiuDeGravidade =
    gravidadeAnterior === null ? true : nivelNumerico > gravidadeAnterior;

  return {
    titulo,
    corpo,
    tag,
    icon: ICONE_NOTIFICACAO_VITRA,
    badge: BADGE_MONOCROMATICO_NOTIFICACAO_VITRA,
    gravidade,
    nivelGravidadeNumerico: nivelNumerico,
    renotify: subiuDeGravidade,
    actions: [{ action: 'ver_item', title: 'Ver item' }],
    data: {
      tipo: 'alerta_item',
      abaDestino: 'vitrine',
      aba: 'vitrine',
      urlDestino,
      ...(produtoId ? { produtoId } : {}),
      alertaId,
      setor: item.categoria,
      gravidade,
    },
  };
}

export const HORARIOS_LEMBRETE_CONTAGEM: ReadonlyArray<{
  turno: TurnoConferenciaVitrine;
  hora: number;
  minuto: number;
  rotuloHorario: string;
}> = [
  { turno: 'manha', hora: 9, minuto: 0, rotuloHorario: '09:00' },
  { turno: 'tarde', hora: 15, minuto: 0, rotuloHorario: '15:00' },
] as const;

export const JANELA_TOLERANCIA_LEMBRETE_CONTAGEM_MINUTOS = 45;

export const PREFIXO_STORAGE_LEMBRETE_CONTAGEM = 'vitra_lembrete_contagem';

export function gerarChaveDeduplicacaoLembreteContagem(
  dataIso: string,
  turno: TurnoConferenciaVitrine
): string {
  return `${PREFIXO_STORAGE_LEMBRETE_CONTAGEM}_${diaLocalDeIso(dataIso)}_${turno}`;
}

export function montarPayloadNotificacaoLembreteContagem(
  turno: TurnoConferenciaVitrine,
  dataIso: string = dataLocalIso()
): PayloadNotificacaoNativaVitra {
  const ehManha = turno === 'manha';
  const rotuloTurno = ehManha ? 'Manhã' : 'Tarde';
  const titulo = `⏰ Contagem da ${rotuloTurno} · Vitra`;
  const corpo = `Hora da contagem da ${rotuloTurno} — Conferir saldos da vitrine e estoque.`;
  const urlDestino = `/?lembreteContagem=${encodeURIComponent(turno)}`;

  return {
    titulo,
    corpo,
    tag: `vitra-lembrete-contagem-${diaLocalDeIso(dataIso)}-${turno}`,
    icon: ICONE_NOTIFICACAO_VITRA,
    badge: BADGE_MONOCROMATICO_NOTIFICACAO_VITRA,
    gravidade: 'atencao',
    nivelGravidadeNumerico: 2,
    renotify: true,
    actions: [{ action: 'abrir_balanco', title: `Abrir Balanço (${rotuloTurno})` }],
    data: {
      tipo: 'lembrete_contagem',
      abaDestino: 'contagem',
      aba: 'contagem',
      urlDestino,
      turno,
    },
  };
}

export function jaExisteContagemRegistradaNoTurnoHoje(
  conferencias: ReadonlyArray<HistoricoConferenciaVitrine>,
  dataHojeIso: string,
  turno: TurnoConferenciaVitrine
): boolean {
  const diaAlvo = diaLocalDeIso(dataHojeIso);
  for (const conf of filtrarApenasConferenciasFormaisDeTurno(conferencias)) {
    if (obterDataIsoConferencia(conf) !== diaAlvo) continue;
    if (classificarTurnoConferencia(conf) === turno) {
      return true;
    }
  }
  return false;
}

export interface AvaliacaoAgendadorLembreteContagem {
  deveDisparar: boolean;
  turno: TurnoConferenciaVitrine | null;
  dataIso: string;
  chaveDeduplicacao: string | null;
  minutosAposHorario: number | null;
}

/**
 * Avalia no relógio local do dispositivo (ex.: America/Rio_Branco ou fuso local configurado)
 * se há um lembrete de contagem (09:00 Manhã ou 15:00 Tarde) elegível para disparo agora:
 * - Dentro da janela [HH:00, HH:00 + tolerânciaMinutos] (padrão 45 min para cobrir celular que acordou do bloqueio);
 * - Ainda não disparado hoje para aquele turno (`chavesJaDisparadas`);
 * - Ainda não houve contagem formal concluída naquele turno hoje (`conferencias`).
 */
export function avaliarDisparoLembreteContagem(params: {
  agora?: Date;
  toleranciaMinutos?: number;
  conferencias?: ReadonlyArray<HistoricoConferenciaVitrine>;
  chavesJaDisparadas?: ReadonlySet<string>;
}): AvaliacaoAgendadorLembreteContagem {
  const agora = params.agora ?? new Date();
  const tolerancia = Math.max(
    1,
    Math.min(180, params.toleranciaMinutos ?? JANELA_TOLERANCIA_LEMBRETE_CONTAGEM_MINUTOS)
  );
  const dataIso = dataLocalIso(agora);
  const minutosDoDia = agora.getHours() * 60 + agora.getMinutes();

  for (const slot of HORARIOS_LEMBRETE_CONTAGEM) {
    const alvoMinutos = slot.hora * 60 + slot.minuto;
    const diff = minutosDoDia - alvoMinutos;
    if (diff < 0 || diff > tolerancia) {
      continue;
    }

    const chave = gerarChaveDeduplicacaoLembreteContagem(dataIso, slot.turno);
    if (params.chavesJaDisparadas?.has(chave)) {
      continue;
    }

    if (
      params.conferencias &&
      jaExisteContagemRegistradaNoTurnoHoje(
        params.conferencias,
        dataIso,
        slot.turno
      )
    ) {
      continue;
    }

    return {
      deveDisparar: true,
      turno: slot.turno,
      dataIso,
      chaveDeduplicacao: chave,
      minutosAposHorario: diff,
    };
  }

  return {
    deveDisparar: false,
    turno: null,
    dataIso,
    chaveDeduplicacao: null,
    minutosAposHorario: null,
  };
}

export type ComandoDeepLinkNotificacao =
  | {
      tipo: 'focar_item_alerta';
      produtoId: string;
      alertaId?: string | null;
    }
  | {
      tipo: 'abrir_balanco_turno';
      turno: TurnoConferenciaVitrine;
    };

/**
 * Extrai comandos de deep link a partir da query string (`?alertaItem=<id>` ou `?lembreteContagem=manha|tarde`)
 * ou de mensagens enviadas pelo Service Worker (`VITRA_FOCAR_ITEM` / `VITRA_ABRIR_BALANCO`).
 */
export function extrairComandoDeepLinkDeSearchParams(
  search: string
): ComandoDeepLinkNotificacao | null {
  if (!search) return null;
  const params = new URLSearchParams(
    search.startsWith('?') ? search : `?${search}`
  );

  const alertaItem = (params.get('alertaItem') ?? '').trim();
  if (alertaItem) {
    const alertaId = (params.get('alertaId') ?? '').trim() || null;
    return {
      tipo: 'focar_item_alerta',
      produtoId: alertaItem,
      alertaId,
    };
  }

  const turnoParam = normalizarTurnoConferencia(
    (params.get('lembreteContagem') ?? params.get('turnoContagem') ?? '').trim()
  );
  if (turnoParam) {
    return {
      tipo: 'abrir_balanco_turno',
      turno: turnoParam,
    };
  }

  return null;
}

export function extrairComandoDeepLinkDeMensagemSw(
  mensagem: unknown
): ComandoDeepLinkNotificacao | null {
  if (!mensagem || typeof mensagem !== 'object') return null;
  const msg = mensagem as {
    type?: unknown;
    produtoId?: unknown;
    alertaId?: unknown;
    turno?: unknown;
  };

  if (
    msg.type === 'VITRA_FOCAR_ITEM' &&
    typeof msg.produtoId === 'string' &&
    msg.produtoId.trim() !== ''
  ) {
    return {
      tipo: 'focar_item_alerta',
      produtoId: msg.produtoId.trim(),
      alertaId:
        typeof msg.alertaId === 'string' && msg.alertaId.trim() !== ''
          ? msg.alertaId.trim()
          : null,
    };
  }

  if (msg.type === 'VITRA_ABRIR_BALANCO') {
    const turno = normalizarTurnoConferencia(
      typeof msg.turno === 'string' ? msg.turno : undefined
    );
    if (turno) {
      return {
        tipo: 'abrir_balanco_turno',
        turno,
      };
    }
  }

  return null;
}
