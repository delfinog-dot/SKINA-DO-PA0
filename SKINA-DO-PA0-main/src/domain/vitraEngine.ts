import type {
  CategoriaProdutoVitrine,
  ItemReconciliacaoInventario,
  ItemVitrineView,
  PapelUsuario,
  ProdutoSkina,
  RegistroInventarioDiario,
  StatusVitrine,
  TipoAcaoReposicao,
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

export const LIMITE_MAXIMO_QUANTIDADE_VITRINE = 9999;

export const MENSAGEM_LIMITE_MAXIMO_CONTAGEM = `A quantidade máxima permitida é ${LIMITE_MAXIMO_QUANTIDADE_VITRINE}.`;

export const MENSAGEM_LIMITE_MAXIMO_REPOSICAO = `A quantidade máxima por reposição é ${LIMITE_MAXIMO_QUANTIDADE_VITRINE}.`;

export interface ItemCatalogoSetorVitrine {
  id: CategoriaProdutoVitrine;
  rotuloFiltro: string;
  rotuloModal: string;
  origemPadrao: OrigemProdutoDb;
}

export const CATALOGO_SETORES_VITRINE: readonly ItemCatalogoSetorVitrine[] = [
  {
    id: 'forno',
    rotuloFiltro: 'Panificação / Cesto',
    rotuloModal: 'Pães / Padaria',
    origemPadrao: 'producao_propria',
  },
  {
    id: 'salgados',
    rotuloFiltro: 'Estufa Quente',
    rotuloModal: 'Salgados',
    origemPadrao: 'terceirizado',
  },
  {
    id: 'tapioca_lanches',
    rotuloFiltro: 'Lanches',
    rotuloModal: 'Lanches',
    origemPadrao: 'producao_propria',
  },
  {
    id: 'confeitaria',
    rotuloFiltro: 'Confeitaria / Vitrine Fria',
    rotuloModal: 'Doces / Bolos',
    origemPadrao: 'producao_propria',
  },
  {
    id: 'frios',
    rotuloFiltro: 'Frios / Revenda',
    rotuloModal: 'Frios / Revenda',
    origemPadrao: 'revenda',
  },
  {
    id: 'bebidas',
    rotuloFiltro: 'Geladeira / Bebidas',
    rotuloModal: 'Bebidas / Revenda',
    origemPadrao: 'revenda',
  },
  {
    id: 'subprodutos',
    rotuloFiltro: 'Outros',
    rotuloModal: 'Outros',
    origemPadrao: 'producao_propria',
  },
] as const;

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
  const tipoAcaoCalculado = classificarTipoReposicao({
    origem: item.origem,
    categoria: item.categoria,
    quantidadeAtual: saldo,
    nivelAlertaAberto: item.nivelAlertaAberto,
  });
  const tipoAcao =
    tipoAcaoCalculado === 'pedir_compra'
      ? 'pedir_compra'
      : item.tipoAcaoReposicao ?? tipoAcaoCalculado;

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

  const tipoAcaoCalculado = classificarTipoReposicao({
    origem: origemEfetiva,
    categoria: item.categoria,
    quantidadeAtual: saldo,
    nivelAlertaAberto: nivelEfetivo,
  });

  const tipoAcaoReposicao: TipoAcaoReposicao =
    tipoAcaoCalculado === 'pedir_compra'
      ? 'pedir_compra'
      : item.tipoAcaoReposicao &&
        (nivel === undefined || nivel === item.nivelAlertaAberto)
      ? item.tipoAcaoReposicao
      : tipoAcaoCalculado;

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
      if (origem === 'revenda') {
        return 'frios';
      }
      const nomeLimpo = (nome ?? '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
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
        'Os dados informados violam as regras de limite ou formato da vitrine (0 a 9999).',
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
 * Regra explícita de domínio: Bandeja (bdj) e Cap. bandeja são exclusivos
 * para produtos do setor de Pães / Padaria ('forno' | 'panificacao') com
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
 * Retorna as opções de unidade liberadas para o produto conforme setor e origem:
 * - Produção de pães: ['un', 'bdj']
 * - Demais setores/origens: ['un']
 */
export function obterUnidadesPermitidasProduto(
  setor?: SetorProdutoVitrine | null,
  origem?: OrigemProdutoDb | null
): readonly UnidadeVitrine[] {
  return permiteBandejaProducaoPaes(setor, origem) ? ['un', 'bdj'] : ['un'];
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
  const unidade: UnidadeVitrine = querBandeja ? 'bdj' : 'un';
  const unidadeControleDb: UnidadeControleDb = querBandeja
    ? 'bandeja'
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

  const numero =
    typeof bruto === 'string' ? Number(bruto.trim()) : Number(bruto);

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
 * inteiros estritos, estoque_minimo >= 0, estoque_ideal >= 1, <= 9999 e estoque_minimo < estoque_ideal.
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
 * Valida estritamente as strings digitadas em Mínimo (0..9999) e Meta ideal (1..9999)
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
 * Valida entradas numéricas de contagem na vitrine ou na aba Contagem no intervalo [0, 9999].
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

  return { valido: true, quantidade: numero, acimaDoMaximo: false };
}

/**
 * Valida entradas numéricas de reposição no intervalo [1, 9999].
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

  return { valido: true, quantidade: numero, acimaDoMaximo: false };
}

/**
 * Extrai estritamente o inteiro positivo (1..9999) digitado no campo controlado "Repor",
 * retornando null para vazio, zero, negativo, acima de 9999 ou texto inválido — nunca aplicando fallback oculto.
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
    };
  }

  const categoria = produtoEdicao.categoria;
  const origemProduto: OrigemProdutoDb =
    categoria === 'salgados'
      ? 'terceirizado'
      : produtoEdicao.origem ?? obterOrigemPadraoPorSetor(categoria);
  const aceitaBandeja = permiteBandejaProducaoPaes(categoria, origemProduto);
  const capSalva = produtoEdicao.equivalencia.capacidadeBandeja;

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
// 3. AGRUPAMENTO DE CONFERÊNCIAS SALVAS EM LOTE (JANELA DE ATÉ 5 SEGUNDOS)
// ============================================================================

export type TurnoConferenciaVitrine = 'abertura' | 'troca_turno' | 'fechamento';

export const ORDEM_TURNOS_CONFERENCIA: readonly TurnoConferenciaVitrine[] = [
  'abertura',
  'troca_turno',
  'fechamento',
] as const;

export const ROTULO_TURNO_CONFERENCIA: Record<TurnoConferenciaVitrine, string> =
  {
    abertura: 'Abertura',
    troca_turno: 'Troca de Turno',
    fechamento: 'Fechamento',
  };

/**
 * Marcadores determinísticos em milissegundos no TIMESTAMPTZ de public.conferencias_vitrine
 * para preservar o fluxo de turno escolhido (Abertura, Troca de Turno, Fechamento) e distinguir
 * ajustes unitários rápidos feitos nos cards da Vitrine (404ms) entre diferentes contas,
 * recarregamentos e dispositivos sem alterar as 6 tabelas do Supabase.
 */
export const MARCADOR_MS_TURNO_CONFERENCIA: Record<
  TurnoConferenciaVitrine,
  number
> = {
  abertura: 101,
  troca_turno: 202,
  fechamento: 303,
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
  dt.setUTCMilliseconds(MARCADOR_MS_TURNO_CONFERENCIA[turno]);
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
  if (ms === MARCADOR_MS_TURNO_CONFERENCIA.abertura) return 'abertura';
  if (ms === MARCADOR_MS_TURNO_CONFERENCIA.troca_turno) return 'troca_turno';
  if (ms === MARCADOR_MS_TURNO_CONFERENCIA.fechamento) return 'fechamento';
  return undefined;
}

export interface ReferenciaTurnoConferencia
  extends Pick<
    RegistroInventarioDiario,
    'dataReferencia' | 'turno' | 'registradoEm'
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
  /** Soma das reduções observadas nas contagens deste produto ao longo do dia (zero dados financeiros). */
  saidaObservada: number;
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

    enriquecidosPorId.set(conf.id, {
      id: conf.id,
      usuarioId: conf.usuarioId,
      criadoEm: conf.criadoEm,
      horario: formatarHoraBr(conf.criadoEm),
      ...(ehAvulso ? {} : { turno: classificarTurnoConferencia(conf) }),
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
 * Determina o fluxo operacional do turno da contagem:
 * 1) prioriza o turno explícito do lote;
 * 2) decodifica o marcador de turno persistido em criadoEm (TIMESTAMPTZ);
 * 3) infere pela hora local de criadoEm para registros legados sem marcador
 *    (Abertura: < 12h | Troca de Turno: 12h–17:59 | Fechamento: >= 18h).
 */
export function classificarTurnoConferencia(
  conf: Pick<HistoricoConferenciaVitrine, 'criadoEm' | 'turno'>
): TurnoConferenciaVitrine {
  if (
    conf.turno === 'abertura' ||
    conf.turno === 'troca_turno' ||
    conf.turno === 'fechamento'
  ) {
    return conf.turno;
  }

  const turnoTimestamp = extrairTurnoDeTimestampConferencia(conf.criadoEm);
  if (turnoTimestamp) {
    return turnoTimestamp;
  }

  const dt = new Date(conf.criadoEm);
  if (Number.isNaN(dt.getTime())) {
    return 'troca_turno';
  }

  const hora = dt.getHours();
  if (hora < 12) return 'abertura';
  if (hora < 18) return 'troca_turno';
  return 'fechamento';
}

/**
 * Vincula o turno conhecido (marcador no timestamp, IDs salvos no dispositivo ou inventários
 * da sessão) aos lotes de conferência sincronizados do Supabase, preservando o turno mesmo
 * após alternar entre perfis (gestao/balcao).
 */
export function vincularTurnosConhecidosConferencias(
  conferencias: ReadonlyArray<HistoricoConferenciaVitrine>,
  inventariosRecentes: ReadonlyArray<ReferenciaTurnoConferencia> = []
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

    if (conf.turno) return conf;

    const turnoTimestamp = extrairTurnoDeTimestampConferencia(conf.criadoEm);
    if (turnoTimestamp) {
      return { ...conf, turno: turnoTimestamp };
    }

    if (inventariosRecentes.length === 0) {
      return conf;
    }

    // 1) Correspondência exata por ID da conferência no lote
    for (const inv of inventariosRecentes) {
      if (
        (inv.id && inv.id === conf.id) ||
        (inv.conferenciaIds && inv.conferenciaIds.includes(conf.id))
      ) {
        return { ...conf, turno: inv.turno };
      }
    }

    // 2) Correspondência por proximidade temporal na mesma data de referência
    const dataConf = obterDataIsoConferencia(conf);
    const tsConf = new Date(conf.criadoEm).getTime();
    if (!Number.isFinite(tsConf)) return conf;

    let melhorTurno: TurnoConferenciaVitrine | undefined;
    let menorDiff = Number.POSITIVE_INFINITY;

    for (const inv of inventariosRecentes) {
      const dataInv = diaLocalDeIso(inv.dataReferencia);
      if (dataInv !== dataConf) continue;

      const tsInv = new Date(inv.registradoEm).getTime();
      if (!Number.isFinite(tsInv)) continue;

      const diff = Math.abs(tsConf - tsInv);
      if (diff <= JANELA_AGRUPAMENTO_LOTE_MS && diff < menorDiff) {
        menorDiff = diff;
        melhorTurno = inv.turno;
      }
    }

    return melhorTurno ? { ...conf, turno: melhorTurno } : conf;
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
    saldoFinal: number;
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
      abertura: new Map(),
      troca_turno: new Map(),
      fechamento: new Map(),
    };
    const registrosVisiveisDiaAsc: RegistroConferenciaExibicao[] = [];
    const registrosVisiveisPorTurnoAsc: Record<
      TurnoConferenciaVitrine,
      RegistroConferenciaExibicao[]
    > = {
      abertura: [],
      troca_turno: [],
      fechamento: [],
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
              atualDia.saidaObservada += reducaoObservada;
            } else {
              acumuladorProdutosDia.set(item.produtoId, {
                produtoId: item.produtoId,
                produtoNome: item.produtoNome,
                unidade: item.unidade,
                saldoFinal: item.quantidadeDigitada,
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
        const regExibicao: RegistroConferenciaExibicao = {
          id: conf.id,
          usuarioId: conf.usuarioId,
          criadoEm: conf.criadoEm,
          horario: formatarHoraBr(conf.criadoEm),
          ...(turnoEfetivo ? { turno: turnoEfetivo } : {}),
          responsavelNome: conf.responsavelNome,
          responsavelRotulo: formatarRotuloPerfilConferencia(
            conf.responsavelNome
          ),
          tomPerfil: classificarTomPerfilConferencia(
            conf.responsavelNome,
            conf.responsavelPapel
          ),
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

        return {
          produtoId: acc.produtoId,
          produtoNome: acc.produtoNome,
          unidade: acc.unidade,
          saldoFinal: acc.saldoFinal,
          variacaoDia,
          saidaObservada: acc.saidaObservada,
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
