export type PapelUsuario = 'gestao' | 'balcao' | 'producao';

export interface PerfilUsuario {
  id: string;
  authUserId: string | null;
  email?: string;
  nome: string;
  papel: PapelUsuario;
  funcao: string;
}

export type CategoriaProdutoVitrine =
  | 'forno'
  | 'salgados'
  | 'tapioca_lanches'
  | 'confeitaria'
  | 'frios'
  | 'bebidas'
  | 'subprodutos';

export type UnidadeVitrine = 'un' | 'bdj' | 'pct' | 'kg';

export type BasePesoReferenciaPaes = 'un' | 'bdj';

export type TurnoConferencia = 'manha' | 'tarde';

export type StatusVitrine = 'critico' | 'atencao' | 'abastecido';

export type TipoAcaoReposicao = 'pedir_compra';

export type IconeProduto =
  | 'pao_frances'
  | 'pao_queijo'
  | 'tapioca'
  | 'misto'
  | 'coxinha'
  | 'enroladinho'
  | 'pao_doce'
  | 'bolo'
  | 'croissant'
  | 'queijo'
  | 'presunto'
  | 'cafe'
  | 'suco'
  | 'torrada'
  | 'farinha';

export interface EquivalenciaProduto {
  unidadeVenda: UnidadeVitrine;
  /** Quantidade de unidades que cabem em 1 bandeja cheia (aplicável apenas à produção de pães) */
  capacidadeBandeja: number | null;
  /** Peso de referência em kg (por unidade ou por bandeja — exclusivo do setor de Pães) */
  pesoReferenciaKg?: number | null;
  /** Base informada para o peso de referência nos Pães ('un' ou 'bdj') */
  basePesoReferencia?: BasePesoReferenciaPaes | null;
  validadeDias?: number;
}

export interface ProdutoSkina {
  id: string;
  /** Código curto de referência rápida na vitrine (sem código 99) */
  codigoPdv: string;
  codigoBarras: string;
  nome: string;
  apelidos: string[];
  categoria: CategoriaProdutoVitrine;
  origem?: 'producao_propria' | 'terceirizado' | 'revenda';
  icone: IconeProduto;
  unidade: UnidadeVitrine;
  /** Se aparece nos atalhos rápidos do balcão */
  top15: boolean;
  equivalencia: EquivalenciaProduto;
  /** Quantidade inicial de abertura */
  estoqueInicial: number;
  /** Saldo atual disponível na vitrine */
  quantidadeAtual: number;
  /** Limite crítico (vermelho) */
  estoqueMinimo: number;
  /** Meta de vitrine abastecida (verde) */
  estoqueIdeal: number;
  /** Lote padrão sugerido ao repor */
  loteReposicaoPadrao: number;
  /** Alerta aberto registrado para este produto */
  solicitacaoReposicaoAberta: boolean;
  /** Nível do alerta aberto persistido em alertas_reposicao (quando houver) */
  nivelAlertaAberto?: 'atencao' | 'critico' | null;
  atualizadoEm: string;
}

export interface ItemVitrineView extends ProdutoSkina {
  status: StatusVitrine;
  tipoAcaoReposicao: TipoAcaoReposicao;
  faltanteParaIdeal: number;
  percentualOcupacao: number;
  bandejasDisponiveis: number;
}

export type TipoMovimentacaoVitrine = 'reposicao' | 'ajuste_contagem';

export interface MovimentacaoVitrine {
  id: string;
  tipo: TipoMovimentacaoVitrine;
  produtoId: string;
  produtoNome: string;
  quantidadeUnidades: number;
  quantidadeBandejas?: number;
  saldoApos: number;
  motivo?: string;
  responsavel: string;
  dataReferencia: string;
  registradoEm: string;
}

export interface ItemReconciliacaoInventario {
  produtoId: string;
  produtoNome: string;
  unidade: UnidadeVitrine;
  capacidadeBandeja: number;
  estoqueInicial: number;
  saldoEsperado: number;
  contagemFisica: number;
  divergenciaUnidades: number;
  divergenciaBandejas: number;
}

export interface RegistroInventarioDiario {
  id: string;
  dataReferencia: string;
  turno: TurnoConferencia;
  /** Horário exato local da conclusão da contagem (HH:mm, ex.: 07:45, 15:20) */
  horarioConclusao?: string;
  responsavel: string;
  descricao?: string;
  setoresSelecionados?: CategoriaProdutoVitrine[];
  itens: ItemReconciliacaoInventario[];
  totalDivergenciaNegativa: number;
  registradoEm: string;
}

export type FaixaSugestaoReposicaoPosBalanco =
  | 'zerado'
  | 'critico'
  | 'atencao';

export interface ItemSugestaoReposicaoPosBalanco {
  produtoId: string;
  produtoNome: string;
  faixa: FaixaSugestaoReposicaoPosBalanco;
  novaUrgencia: boolean;
}

export interface SugestaoReposicaoPosBalanco {
  turno: TurnoConferencia;
  horarioConclusao: string;
  itens: ItemSugestaoReposicaoPosBalanco[];
}

export interface EstadoVitra {
  produtos: ProdutoSkina[];
  movimentacoes: MovimentacaoVitrine[];
  inventarios: RegistroInventarioDiario[];
  somAlertasAtivo: boolean;
}
