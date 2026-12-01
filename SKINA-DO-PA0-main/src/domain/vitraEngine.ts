import type {
  CategoriaProdutoVitrine,
  ItemReconciliacaoInventario,
  ItemVitrineView,
  PapelUsuario,
  ProdutoSkina,
  StatusVitrine,
  TipoAcaoReposicao,
} from '../types/bakery.ts';
import type { NivelAlertaDb } from '../types/database.ts';
import {
  diaLocalDeIso,
  formatarDataBr,
  formatarDataHoraBr,
  formatarHoraBr,
  formatarRotuloGrupoDataBr,
} from '../utils/dataLocal.ts';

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
 * Classifica o fluxo operacional de reposição do produto:
 * - producao_propria -> 'retirar_vitrine' (levar da produção/forno para a vitrine)
 * - terceirizado -> 'pedir_compra' (pedir/encomendar ao fornecedor)
 * - revenda -> 'retirar_vitrine' em nível 'atencao' (estoque interno/geladeira)
 *              e 'pedir_compra' em nível 'critico' (saldo zerado ou alerta crítico sem reserva)
 */
export function classificarTipoReposicao(
  produto: Pick<
    ProdutoSkina,
    'origem' | 'categoria' | 'quantidadeAtual' | 'nivelAlertaAberto'
  >
): TipoAcaoReposicao {
  const origemEfetiva: NonNullable<ProdutoSkina['origem']> =
    produto.origem ??
    (produto.categoria === 'salgados'
      ? 'terceirizado'
      : produto.categoria === 'bebidas' || produto.categoria === 'frios'
      ? 'revenda'
      : 'producao_propria');

  if (origemEfetiva === 'producao_propria') {
    return 'retirar_vitrine';
  }

  if (origemEfetiva === 'terceirizado') {
    return 'pedir_compra';
  }

  const nivelCriticoSemReserva =
    produto.quantidadeAtual <= 0 || produto.nivelAlertaAberto === 'critico';

  return nivelCriticoSemReserva ? 'pedir_compra' : 'retirar_vitrine';
}

export const ROTULO_PEDIDO_MANUAL_BALCAO = 'Pedido manual do balcão';

export interface SugestaoAlertaReposicao {
  pedidoManualSemFaltante: boolean;
  quantidadeFaltante: number | null;
  quantidadeParaConfirmar: number;
  rotuloAcao: string;
}

/**
 * Calcula a sugestão exibida para um item em alerta de reposição.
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
  const tipoAcao =
    item.tipoAcaoReposicao ??
    classificarTipoReposicao({
      origem: item.origem,
      categoria: item.categoria,
      quantidadeAtual: saldo,
      nivelAlertaAberto: item.nivelAlertaAberto,
    });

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
    rotuloAcao:
      tipoAcao === 'pedir_compra'
        ? `Pedir: +${faltante} ${item.unidade}`
        : `Sugerido: +${faltante} ${item.unidade}`,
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
 * conforme a fila operacional (retirar_vitrine vs pedir_compra), origem e saldo,
 * sem nenhum valor financeiro.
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

  const origemEfetiva: NonNullable<ProdutoSkina['origem']> =
    item.origem ??
    (item.categoria === 'salgados'
      ? 'terceirizado'
      : item.categoria === 'bebidas' || item.categoria === 'frios'
      ? 'revenda'
      : 'producao_propria');

  const tipoAcaoReposicao: TipoAcaoReposicao =
    item.tipoAcaoReposicao &&
    (nivel === undefined || nivel === item.nivelAlertaAberto)
      ? item.tipoAcaoReposicao
      : classificarTipoReposicao({
          origem: origemEfetiva,
          categoria: item.categoria,
          quantidadeAtual: saldo,
          nivelAlertaAberto: nivelEfetivo,
        });

  const faltanteParaMeta = estoqueIdeal - saldo;
  const sugestaoExplicita =
    item.sugestaoReposicao !== undefined
      ? Math.max(1, Math.round(item.sugestaoReposicao))
      : faltanteParaMeta > 0
      ? faltanteParaMeta
      : null;

  const setorLabel =
    item.setorLabel?.trim() || ROTULO_SETOR_VITRINE[item.categoria];

  if (tipoAcaoReposicao === 'pedir_compra') {
    const titulo =
      origemEfetiva === 'revenda'
        ? `Sem Reserva (Comprar) · ${item.nome}`
        : `Pedir ao Fornecedor · ${item.nome}`;
    const acaoTexto =
      sugestaoExplicita !== null
        ? `Pedir +${sugestaoExplicita} ${item.unidade}`
        : ROTULO_PEDIDO_MANUAL_BALCAO;
    const corpo = `Restam ${saldo} ${item.unidade} (meta: ${estoqueIdeal} ${item.unidade}) · ${acaoTexto} · ${setorLabel}`;
    return { titulo, corpo };
  }

  const urgente = saldo === 0 || nivelEfetivo === 'critico';
  const titulo = urgente
    ? `Urgente · Retirar ${item.nome}`
    : `Retirar para Vitrine · ${item.nome}`;
  const acaoTexto =
    sugestaoExplicita !== null
      ? `Levar +${sugestaoExplicita} ${item.unidade}`
      : ROTULO_PEDIDO_MANUAL_BALCAO;
  const corpo = `Restam ${saldo} ${item.unidade} (mín: ${estoqueMinimo} ${item.unidade}) · ${acaoTexto} · ${setorLabel}`;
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

export interface ValidacaoParametrosEstoque {
  valido: boolean;
  erro?: string;
}

export const MENSAGEM_MINIMO_MENOR_QUE_META =
  'O estoque mínimo deve ser menor que a meta ideal';

/**
 * Valida os parâmetros de estoque do produto:
 * estoque_minimo >= 0 e estoque_minimo < estoque_ideal.
 */
export function validarParametrosEstoqueProduto(
  estoqueMinimo: number,
  estoqueIdeal: number
): ValidacaoParametrosEstoque {
  if (!Number.isFinite(estoqueMinimo) || !Number.isFinite(estoqueIdeal)) {
    return { valido: false, erro: 'Informe valores numéricos válidos.' };
  }
  if (estoqueMinimo < 0) {
    return { valido: false, erro: 'O estoque mínimo não pode ser negativo.' };
  }
  if (estoqueMinimo >= estoqueIdeal) {
    return { valido: false, erro: MENSAGEM_MINIMO_MENOR_QUE_META };
  }
  return { valido: true };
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
      const cap = Math.max(1, p.equivalencia.capacidadeBandeja);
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
  const qtdSegura = Math.max(0, Math.round(quantidadeDigitada));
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
  const qtdSegura = Math.max(1, Math.round(quantidadeReposta));
  return produtos.map((p) => {
    if (p.id !== produtoId) return p;
    const novoSaldo =
      novoSaldoConfirmado !== undefined
        ? Math.max(0, Math.round(novoSaldoConfirmado))
        : p.quantidadeAtual + qtdSegura;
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
    limpo === '99' ||
    limpo === '099' ||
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
  const cap = Math.max(1, produto.equivalencia.capacidadeBandeja);
  const saldoEsperado = Math.max(0, produto.quantidadeAtual);
  const fisico = Math.max(0, Math.round(contagemFisicaUnidades));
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
// 3. AGRUPAMENTO DE CONFERÊNCIAS SALVAS EM LOTE (JANELA DE ATÉ 5 SEGUNDOS)
// ============================================================================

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
  responsavelNome: string;
  responsavelPapel?: PapelUsuario;
  totalItens: number;
  itens: ItemConferenciaAgrupado[];
  resumoItens: string;
}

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
  responsavelNome: string;
  responsavelRotulo: string;
  tomPerfil: TomSeloPerfilConferencia;
  totalItens: number;
  itens: ItemConferenciaComVariacao[];
}

export interface GrupoConferenciaPorDia {
  dataIso: string;
  rotuloData: string;
  registros: RegistroConferenciaExibicao[];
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
    tsReferencia: number;
    responsavelNome: string;
    responsavelPapel?: PapelUsuario;
    produtosIds: Set<string>;
    itens: ItemConferenciaAgrupado[];
  }

  const grupos: GrupoEmConstrucao[] = [];

  for (const linha of ordenadas) {
    const tsLinha = new Date(linha.criadoEm).getTime();
    const ultimoGrupo = grupos[grupos.length - 1];

    const pertenceAoMesmoLote =
      Boolean(ultimoGrupo) &&
      ultimoGrupo.usuarioId === linha.usuarioId &&
      Number.isFinite(tsLinha) &&
      Number.isFinite(ultimoGrupo.tsReferencia) &&
      Math.abs(ultimoGrupo.tsReferencia - tsLinha) <=
        JANELA_AGRUPAMENTO_LOTE_MS &&
      !ultimoGrupo.produtosIds.has(linha.produtoId);

    if (pertenceAoMesmoLote && ultimoGrupo) {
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

/**
 * Agrupa o histórico de conferências por data em ordem cronológica decrescente
 * ("Hoje, DD/MM/AAAA", "Ontem, DD/MM/AAAA" ou "DD/MM/AAAA", sem travessão)
 * e calcula a variação (Delta) de cada produto em relação à contagem imediatamente anterior.
 */
export function agruparHistoricoConferenciasPorDia(
  conferencias: ReadonlyArray<HistoricoConferenciaVitrine>,
  referenciaHoje: Date = new Date()
): GrupoConferenciaPorDia[] {
  if (conferencias.length === 0) return [];

  const comIndice = conferencias.map((conf, idx) => ({
    conf,
    idx,
    ts: new Date(conf.criadoEm).getTime(),
  }));

  // Ordena do mais antigo ao mais recente para calcular o Delta real por produto
  const cronologicaAsc = [...comIndice].sort((a, b) => {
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

    enriquecidosPorId.set(conf.id, {
      id: conf.id,
      usuarioId: conf.usuarioId,
      criadoEm: conf.criadoEm,
      horario: formatarHoraBr(conf.criadoEm),
      responsavelNome: conf.responsavelNome,
      responsavelRotulo: formatarRotuloPerfilConferencia(conf.responsavelNome),
      tomPerfil: classificarTomPerfilConferencia(
        conf.responsavelNome,
        conf.responsavelPapel
      ),
      totalItens: itensComVariacao.length,
      itens: itensComVariacao,
    });
  }

  // Reordena do mais recente ao mais antigo para exibição agrupada por dia
  const cronologicaDesc = [...comIndice].sort((a, b) => {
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

    const dataIso = diaLocalDeIso(conf.criadoEm);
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
