import type {
  RealtimeChannel,
  RealtimePostgresChangesPayload,
} from '@supabase/supabase-js';
import {
  exigirSupabaseConfigurado,
  supabase,
  supabaseConfigurado,
} from '../lib/supabase.ts';
import {
  agruparConferenciasPorLote,
  LIMITE_MAXIMO_QUANTIDADE_VITRINE,
  MENSAGEM_CAPACIDADE_BANDEJA_INVALIDA,
  MENSAGEM_LIMITE_MAXIMO_CONTAGEM,
  MENSAGEM_LIMITE_MAXIMO_REPOSICAO,
  normalizarConfiguracaoBandejaProduto,
  validarParametrosEstoqueProduto,
  validarQuantidadeContagemVitrine,
  validarQuantidadeReposicaoVitrine,
  type HistoricoConferenciaVitrine,
  type TurnoConferenciaVitrine,
} from '../domain/vitraEngine.ts';
import { comporTimestampDataContagemLocal } from '../utils/dataLocal.ts';
import type {
  AlertaReposicaoRow,
  CategoriaProdutoDb,
  ConferenciaVitrineRow,
  EstoqueVitrineRow,
  NivelAlertaDb,
  OrigemProdutoDb,
  PapelUsuarioDb,
  ProdutoRow,
  ReposicaoVitrineRow,
  UnidadeControleDb,
  UsuarioRow,
} from '../types/database.ts';

export interface ItemVitrineBancoCombinado {
  produto: ProdutoRow;
  estoque: EstoqueVitrineRow;
  alertaAberto: AlertaReposicaoRow | null;
}

export interface RegistrarContagemDigitadaParams {
  produtoId: string;
  usuarioId: string;
  quantidadeDigitada: number;
  saldoAnterior: number;
  estoqueMinimo: number;
  dataReferencia?: string;
  criadoEm?: string;
}

export interface RegistrarReposicaoParams {
  produtoId: string;
  usuarioId: string;
  quantidadeReposta: number;
  saldoAtual: number;
  estoqueMinimo: number;
}

export interface SolicitarReposicaoParams {
  produtoId: string;
  usuarioId: string;
  nivel?: NivelAlertaDb;
}

export type AcaoBroadcastVitrine =
  | 'contagem'
  | 'reposicao'
  | 'alerta'
  | 'produto'
  | 'produto_removido';

export interface BroadcastVitrinePayload {
  acao: AcaoBroadcastVitrine;
  produtoNome?: string;
  produtoId?: string;
  abertoPor?: string;
  nivel?: NivelAlertaDb;
  turno?: TurnoConferenciaVitrine;
  dataReferencia?: string;
  registradoEm?: string;
}

export interface CadastrarProdutoVitrineParams {
  usuarioId: string;
  papelUsuario: PapelUsuarioDb;
  codigoReferencia: string;
  nome: string;
  categoria: CategoriaProdutoDb;
  origem: OrigemProdutoDb;
  unidadeControle: UnidadeControleDb;
  capacidadeBandeja?: number | null;
  saldoAtual: number;
  estoqueMinimo: number;
  estoqueIdeal: number;
}

export interface AtualizarProdutoVitrineParams {
  produtoId: string;
  usuarioId: string;
  papelUsuario: PapelUsuarioDb;
  codigoReferencia: string;
  nome: string;
  categoria: CategoriaProdutoDb;
  origem: OrigemProdutoDb;
  unidadeControle: UnidadeControleDb;
  capacidadeBandeja?: number | null;
  saldoAtual: number;
  estoqueMinimo: number;
  estoqueIdeal: number;
}

export interface RemoverProdutoVitrineParams {
  produtoId: string;
  usuarioId: string;
  papelUsuario: PapelUsuarioDb;
}

export interface CallbacksVitrineTempoReal {
  onEstoqueChange?: (
    payload: RealtimePostgresChangesPayload<EstoqueVitrineRow>
  ) => void;
  onAlertaChange?: (
    payload: RealtimePostgresChangesPayload<AlertaReposicaoRow>
  ) => void;
  onProdutoChange?: (
    payload: RealtimePostgresChangesPayload<ProdutoRow>
  ) => void;
  onConferenciaChange?: (
    payload: RealtimePostgresChangesPayload<ConferenciaVitrineRow>
  ) => void;
  onBroadcastChange?: (payload: BroadcastVitrinePayload) => void;
  onSyncNecessario?: () => void;
}

export type { HistoricoConferenciaVitrine };

const NOME_CANAL_BROADCAST = 'vitra-sync-broadcast';
const EVENTO_BROADCAST_VITRINE = 'vitrine_mudou';

let canalBroadcastAtivo: RealtimeChannel | null = null;

function calcularPrioridadeOrdenacao(item: ItemVitrineBancoCombinado): number {
  if (item.alertaAberto?.nivel === 'critico' || item.estoque.saldo_atual === 0) {
    return 0;
  }
  if (
    item.alertaAberto?.nivel === 'atencao' ||
    item.estoque.saldo_atual <= item.estoque.estoque_minimo
  ) {
    return 1;
  }
  if (item.estoque.saldo_atual < item.estoque.estoque_ideal) {
    return 2;
  }
  return 3;
}

/**
 * a) Consulta o perfil operacional ativo em public.usuarios vinculado ao auth.users.id
 */
export async function obterPerfilAutenticado(
  authUserId: string
): Promise<UsuarioRow | null> {
  const client = exigirSupabaseConfigurado();

  const { data, error } = await client
    .from('usuarios')
    .select('*')
    .eq('auth_user_id', authUserId)
    .eq('ativo', true)
    .maybeSingle();

  if (error) {
    throw new Error(
      `Não foi possível consultar o perfil do usuário: ${error.message}`
    );
  }

  return data;
}

/**
 * b) Carrega produtos ativos, saldos de estoque_vitrine e alertas abertos em alertas_reposicao,
 * retornando a lista combinada e ordenada por prioridade operacional.
 */
export async function carregarVitrineCompleta(): Promise<
  ItemVitrineBancoCombinado[]
> {
  const client = exigirSupabaseConfigurado();

  const [resProdutos, resEstoques, resAlertas] = await Promise.all([
    client
      .from('produtos')
      .select('*')
      .eq('ativo', true)
      .order('nome', { ascending: true }),
    client.from('estoque_vitrine').select('*'),
    client
      .from('alertas_reposicao')
      .select('*')
      .eq('status', 'aberto')
      .order('criado_em', { ascending: false }),
  ]);

  if (resProdutos.error) {
    throw new Error(
      `Falha ao carregar catálogo da vitrine: ${resProdutos.error.message}`
    );
  }
  if (resEstoques.error) {
    throw new Error(
      `Falha ao carregar saldos da vitrine: ${resEstoques.error.message}`
    );
  }
  if (resAlertas.error) {
    throw new Error(
      `Falha ao carregar alertas de reposição: ${resAlertas.error.message}`
    );
  }

  const mapaEstoque = new Map<string, EstoqueVitrineRow>();
  for (const est of resEstoques.data ?? []) {
    mapaEstoque.set(est.produto_id, est);
  }

  const mapaAlertaAberto = new Map<string, AlertaReposicaoRow>();
  for (const al of resAlertas.data ?? []) {
    if (al.status === 'aberto' && !mapaAlertaAberto.has(al.produto_id)) {
      mapaAlertaAberto.set(al.produto_id, al);
    }
  }

  const agoraIso = new Date().toISOString();

  const combinados: ItemVitrineBancoCombinado[] = (resProdutos.data ?? []).map(
    (produto) => {
      const estoque = mapaEstoque.get(produto.id) ?? {
        id: `est-${produto.id}`,
        produto_id: produto.id,
        saldo_atual: 0,
        estoque_minimo: 0,
        estoque_ideal: Math.max(1, produto.capacidade_bandeja ?? 1),
        atualizado_em: agoraIso,
      };
      const alertaAberto = mapaAlertaAberto.get(produto.id) ?? null;

      return {
        produto,
        estoque,
        alertaAberto,
      };
    }
  );

  return combinados.sort((a, b) => {
    const prioDiff =
      calcularPrioridadeOrdenacao(a) - calcularPrioridadeOrdenacao(b);
    if (prioDiff !== 0) return prioDiff;

    const ocupacaoA =
      a.estoque.estoque_ideal > 0
        ? a.estoque.saldo_atual / a.estoque.estoque_ideal
        : 1;
    const ocupacaoB =
      b.estoque.estoque_ideal > 0
        ? b.estoque.saldo_atual / b.estoque.estoque_ideal
        : 1;
    if (ocupacaoA !== ocupacaoB) return ocupacaoA - ocupacaoB;

    return a.produto.nome.localeCompare(b.produto.nome, 'pt-BR');
  });
}

function rotuloCurtoUnidade(unidade: UnidadeControleDb): string {
  switch (unidade) {
    case 'bandeja':
      return 'bdj';
    case 'duzia':
      return 'dz';
    case 'kg':
      return 'kg';
    default:
      return 'un';
  }
}

/**
 * b.2) Carrega as últimas conferências em public.conferencias_vitrine ordenadas por criado_em DESC,
 * trazendo o nome real do usuário (public.usuarios) e nome/unidade do produto (public.produtos),
 * agrupando automaticamente linhas salvas no mesmo lote (mesmo usuario_id com até 5s de diferença).
 */
export async function carregarUltimasConferenciasNoBanco(
  limite: number = 150
): Promise<HistoricoConferenciaVitrine[]> {
  const client = exigirSupabaseConfigurado();
  const limiteLinhas = Math.max(240, Math.min(1000, limite * 8));

  const { data: comRelacoes, error: errJoin } = await client
    .from('conferencias_vitrine')
    .select(
      'id, produto_id, usuario_id, quantidade_digitada, criado_em, usuarios(nome, papel), produtos(nome, unidade_controle)'
    )
    .order('criado_em', { ascending: false })
    .limit(limiteLinhas);

  if (!errJoin && comRelacoes) {
    const linhasEnriquecidas = comRelacoes.map((c) => {
      const u = Array.isArray(c.usuarios) ? c.usuarios[0] : c.usuarios;
      const p = Array.isArray(c.produtos) ? c.produtos[0] : c.produtos;
      return {
        id: c.id,
        usuarioId: c.usuario_id,
        responsavelNome: u?.nome ?? 'Equipe Skina do Pão',
        responsavelPapel: u?.papel,
        produtoId: c.produto_id,
        produtoNome: p?.nome ?? 'Produto',
        unidade: rotuloCurtoUnidade(p?.unidade_controle ?? 'unidade'),
        quantidadeDigitada: c.quantidade_digitada,
        criadoEm: c.criado_em,
      };
    });

    return agruparConferenciasPorLote(linhasEnriquecidas, limite);
  }

  // Fallback resiliente caso o cache de relacionamentos do PostgREST não esteja atualizado
  const { data: brutas, error: errBrutas } = await client
    .from('conferencias_vitrine')
    .select('*')
    .order('criado_em', { ascending: false })
    .limit(limiteLinhas);

  if (errBrutas) {
    throw new Error(
      `Falha ao carregar histórico de conferências: ${errBrutas.message}`
    );
  }

  if (!brutas || brutas.length === 0) {
    return [];
  }

  const usuarioIds = Array.from(new Set(brutas.map((b) => b.usuario_id)));
  const produtoIds = Array.from(new Set(brutas.map((b) => b.produto_id)));

  const [resUsuarios, resProdutos] = await Promise.all([
    client.from('usuarios').select('id, nome, papel').in('id', usuarioIds),
    client
      .from('produtos')
      .select('id, nome, unidade_controle')
      .in('id', produtoIds),
  ]);

  const mapaUsuarios = new Map<
    string,
    { nome: string; papel?: PapelUsuarioDb }
  >();
  for (const u of resUsuarios.data ?? []) {
    mapaUsuarios.set(u.id, { nome: u.nome, papel: u.papel });
  }

  const mapaProdutos = new Map<
    string,
    { nome: string; unidade_controle: UnidadeControleDb }
  >();
  for (const p of resProdutos.data ?? []) {
    mapaProdutos.set(p.id, {
      nome: p.nome,
      unidade_controle: p.unidade_controle,
    });
  }

  const linhasEnriquecidas = brutas.map((c) => {
    const prod = mapaProdutos.get(c.produto_id);
    const usu = mapaUsuarios.get(c.usuario_id);
    return {
      id: c.id,
      usuarioId: c.usuario_id,
      responsavelNome: usu?.nome ?? 'Equipe Skina do Pão',
      responsavelPapel: usu?.papel,
      produtoId: c.produto_id,
      produtoNome: prod?.nome ?? 'Produto',
      unidade: rotuloCurtoUnidade(prod?.unidade_controle ?? 'unidade'),
      quantidadeDigitada: c.quantidade_digitada,
      criadoEm: c.criado_em,
    };
  });

  return agruparConferenciasPorLote(linhasEnriquecidas, limite);
}

/**
 * c) Registra conferência digitada na vitrine, atualiza saldo_atual e sincroniza
 * alertas_reposicao sem duplicidade para o mesmo produto_id.
 */
export async function registrarContagemDigitadaNoBanco({
  produtoId,
  usuarioId,
  quantidadeDigitada,
  saldoAnterior,
  estoqueMinimo,
  dataReferencia,
  criadoEm,
}: RegistrarContagemDigitadaParams): Promise<{
  conferencia: ConferenciaVitrineRow;
}> {
  const client = exigirSupabaseConfigurado();

  const validacaoQtd = validarQuantidadeContagemVitrine(
    Math.round(quantidadeDigitada)
  );
  if (!validacaoQtd.valido || validacaoQtd.quantidade === null) {
    throw new Error(validacaoQtd.erro ?? MENSAGEM_LIMITE_MAXIMO_CONTAGEM);
  }

  const qtdSegura = validacaoQtd.quantidade;
  const anteriorSeguro = Math.min(
    LIMITE_MAXIMO_QUANTIDADE_VITRINE,
    Math.max(0, Math.round(saldoAnterior))
  );
  const diferenca = qtdSegura - anteriorSeguro;
  const agoraIso = new Date().toISOString();
  const criadoEmConferencia =
    criadoEm ??
    (dataReferencia
      ? comporTimestampDataContagemLocal(dataReferencia)
      : agoraIso);

  const { data: conferencia, error: errConf } = await client
    .from('conferencias_vitrine')
    .insert({
      produto_id: produtoId,
      usuario_id: usuarioId,
      quantidade_digitada: qtdSegura,
      saldo_anterior: anteriorSeguro,
      diferenca,
      criado_em: criadoEmConferencia,
    })
    .select('*')
    .single();

  if (errConf || !conferencia) {
    throw new Error(
      `Falha ao registrar conferência da vitrine: ${errConf?.message ?? 'erro desconhecido'}`
    );
  }

  const { error: errEstoque } = await client
    .from('estoque_vitrine')
    .update({
      saldo_atual: qtdSegura,
      atualizado_em: agoraIso,
    })
    .eq('produto_id', produtoId);

  if (errEstoque) {
    throw new Error(
      `Falha ao atualizar saldo na vitrine: ${errEstoque.message}`
    );
  }

  if (qtdSegura <= estoqueMinimo) {
    const nivel: NivelAlertaDb = qtdSegura === 0 ? 'critico' : 'atencao';

    const { data: alertaAberto, error: errBuscaAlerta } = await client
      .from('alertas_reposicao')
      .select('id, nivel')
      .eq('produto_id', produtoId)
      .eq('status', 'aberto')
      .maybeSingle();

    if (errBuscaAlerta) {
      throw new Error(
        `Falha ao verificar alerta ativo: ${errBuscaAlerta.message}`
      );
    }

    if (alertaAberto) {
      const { error: errUpdAlerta } = await client
        .from('alertas_reposicao')
        .update({ nivel })
        .eq('id', alertaAberto.id);

      if (errUpdAlerta) {
        throw new Error(
          `Falha ao atualizar nível do alerta: ${errUpdAlerta.message}`
        );
      }
    } else {
      const { error: errInsAlerta } = await client
        .from('alertas_reposicao')
        .insert({
          produto_id: produtoId,
          nivel,
          status: 'aberto',
          aberto_por: usuarioId,
        });

      if (errInsAlerta) {
        throw new Error(
          `Falha ao abrir alerta de reposição: ${errInsAlerta.message}`
        );
      }
    }
  } else {
    const { error: errResolve } = await client
      .from('alertas_reposicao')
      .update({
        status: 'resolvido',
        resolvido_por: usuarioId,
        resolvido_em: agoraIso,
      })
      .eq('produto_id', produtoId)
      .eq('status', 'aberto');

    if (errResolve) {
      throw new Error(
        `Falha ao encerrar alerta de reposição: ${errResolve.message}`
      );
    }
  }

  return { conferencia };
}

/**
 * d) Registra reposição na vitrine vinculando eventual alerta aberto,
 * soma quantidadeReposta ao saldoAtual e resolve o alerta quando novoSaldo > estoqueMinimo.
 */
export async function registrarReposicaoNoBanco({
  produtoId,
  usuarioId,
  quantidadeReposta,
  saldoAtual,
  estoqueMinimo,
}: RegistrarReposicaoParams): Promise<{
  reposicao: ReposicaoVitrineRow;
  novoSaldo: number;
}> {
  const client = exigirSupabaseConfigurado();

  const validacaoRepor = validarQuantidadeReposicaoVitrine(
    Math.round(quantidadeReposta)
  );
  if (!validacaoRepor.valido || validacaoRepor.quantidade === null) {
    throw new Error(validacaoRepor.erro ?? MENSAGEM_LIMITE_MAXIMO_REPOSICAO);
  }

  const qtdRepostaSegura = validacaoRepor.quantidade;

  const [{ data: estoqueDb }, { data: alertaAberto, error: errAlertaBusca }] =
    await Promise.all([
      client
        .from('estoque_vitrine')
        .select('saldo_atual, estoque_minimo')
        .eq('produto_id', produtoId)
        .maybeSingle(),
      client
        .from('alertas_reposicao')
        .select('id, nivel')
        .eq('produto_id', produtoId)
        .eq('status', 'aberto')
        .maybeSingle(),
    ]);

  if (errAlertaBusca) {
    throw new Error(
      `Falha ao consultar alerta antes da reposição: ${errAlertaBusca.message}`
    );
  }

  const saldoBase =
    estoqueDb?.saldo_atual !== undefined
      ? Math.max(0, Math.round(estoqueDb.saldo_atual))
      : Math.max(0, Math.round(saldoAtual));
  const minimoEfetivo =
    estoqueDb?.estoque_minimo !== undefined
      ? estoqueDb.estoque_minimo
      : estoqueMinimo;

  const novoSaldo = saldoBase + qtdRepostaSegura;
  if (novoSaldo > LIMITE_MAXIMO_QUANTIDADE_VITRINE) {
    throw new Error(
      `O saldo na vitrine não pode ultrapassar ${LIMITE_MAXIMO_QUANTIDADE_VITRINE} (saldo atual: ${saldoBase}).`
    );
  }
  const agoraIso = new Date().toISOString();

  const { data: reposicao, error: errRep } = await client
    .from('reposicoes_vitrine')
    .insert({
      produto_id: produtoId,
      alerta_id: alertaAberto?.id ?? null,
      usuario_id: usuarioId,
      quantidade_reposta: qtdRepostaSegura,
    })
    .select('*')
    .single();

  if (errRep || !reposicao) {
    throw new Error(
      `Falha ao registrar reposição na vitrine: ${errRep?.message ?? 'erro desconhecido'}`
    );
  }

  const { error: errEstoque } = await client
    .from('estoque_vitrine')
    .update({
      saldo_atual: novoSaldo,
      atualizado_em: agoraIso,
    })
    .eq('produto_id', produtoId);

  if (errEstoque) {
    throw new Error(
      `Falha ao atualizar saldo após reposição: ${errEstoque.message}`
    );
  }

  if (novoSaldo > minimoEfetivo) {
    const resolvidoEm = new Date().toISOString();
    const { error: errResolve } = await client
      .from('alertas_reposicao')
      .update({
        status: 'resolvido',
        resolvido_por: usuarioId,
        resolvido_em: resolvidoEm,
      })
      .eq('produto_id', produtoId)
      .eq('status', 'aberto');

    if (errResolve) {
      throw new Error(
        `Falha ao resolver alerta após reposição: ${errResolve.message}`
      );
    }
  } else if (alertaAberto) {
    const novoNivel: NivelAlertaDb = novoSaldo === 0 ? 'critico' : 'atencao';
    if (alertaAberto.nivel !== novoNivel) {
      await client
        .from('alertas_reposicao')
        .update({ nivel: novoNivel })
        .eq('id', alertaAberto.id);
    }
  }

  return { reposicao, novoSaldo };
}

/**
 * d.2) Registra sinalização manual de reposição no banco (sem duplicar alerta aberto).
 * Se já houver alerta 'aberto' com nível 'atencao' e for solicitado 'critico' (ex.: revenda sem reserva),
 * promove o nível para 'critico' por UPDATE na mesma linha.
 */
export async function solicitarReposicaoNoBanco({
  produtoId,
  usuarioId,
  nivel = 'atencao',
}: SolicitarReposicaoParams): Promise<{
  alerta: AlertaReposicaoRow;
  jaExistia: boolean;
  nivelElevado: boolean;
}> {
  const client = exigirSupabaseConfigurado();

  const { data: existente, error: errBusca } = await client
    .from('alertas_reposicao')
    .select('*')
    .eq('produto_id', produtoId)
    .eq('status', 'aberto')
    .maybeSingle();

  if (errBusca) {
    throw new Error(
      `Falha ao verificar alerta de reposição: ${errBusca.message}`
    );
  }

  if (existente) {
    if (existente.nivel === 'atencao' && nivel === 'critico') {
      const { data: atualizado, error: errUpd } = await client
        .from('alertas_reposicao')
        .update({ nivel: 'critico' })
        .eq('id', existente.id)
        .select('*')
        .single();

      if (errUpd || !atualizado) {
        throw new Error(
          `Falha ao elevar alerta para compra urgente: ${errUpd?.message ?? 'erro desconhecido'}`
        );
      }

      return { alerta: atualizado, jaExistia: false, nivelElevado: true };
    }

    return { alerta: existente, jaExistia: true, nivelElevado: false };
  }

  const { data: criado, error: errInsert } = await client
    .from('alertas_reposicao')
    .insert({
      produto_id: produtoId,
      nivel,
      status: 'aberto',
      aberto_por: usuarioId,
    })
    .select('*')
    .single();

  if (errInsert) {
    // Caso outro terminal tenha acabado de abrir simultaneamente (índice parcial único)
    if (errInsert.code === '23505') {
      const { data: concorrente } = await client
        .from('alertas_reposicao')
        .select('*')
        .eq('produto_id', produtoId)
        .eq('status', 'aberto')
        .maybeSingle();
      if (concorrente) {
        if (concorrente.nivel === 'atencao' && nivel === 'critico') {
          const { data: promovido } = await client
            .from('alertas_reposicao')
            .update({ nivel: 'critico' })
            .eq('id', concorrente.id)
            .select('*')
            .single();
          if (promovido) {
            return { alerta: promovido, jaExistia: false, nivelElevado: true };
          }
        }
        return { alerta: concorrente, jaExistia: true, nivelElevado: false };
      }
    }
    throw new Error(
      `Falha ao sinalizar reposição no banco: ${errInsert.message}`
    );
  }

  if (!criado) {
    throw new Error('Falha ao sinalizar reposição no banco.');
  }

  return { alerta: criado, jaExistia: false, nivelElevado: false };
}

function ehErroRestricaoNotNullCapacidadeBandeja(
  erro?: { code?: string; message?: string } | null
): boolean {
  if (!erro) return false;
  const msg = (erro.message ?? '').toLowerCase();
  if (erro.code === '23502' && msg.includes('capacidade_bandeja')) {
    return true;
  }
  return msg.includes('capacidade_bandeja') && msg.includes('not-null');
}

/**
 * e) Cadastra novo produto na vitrine (restrito ao papel 'gestao'),
 * inicializa estoque_vitrine e cria alerta caso saldo_atual <= estoque_minimo.
 */
export async function cadastrarProdutoVitrineNoBanco(
  params: CadastrarProdutoVitrineParams
): Promise<ItemVitrineBancoCombinado> {
  if (params.papelUsuario !== 'gestao') {
    throw new Error(
      'Apenas usuários com papel de gestão podem cadastrar novos produtos na vitrine.'
    );
  }

  const configBandeja = normalizarConfiguracaoBandejaProduto({
    setor: params.categoria,
    origem: params.origem,
    unidade: params.unidadeControle,
    capacidadeBandeja: params.capacidadeBandeja,
  });
  if (!configBandeja.valido) {
    throw new Error(
      configBandeja.erro ?? MENSAGEM_CAPACIDADE_BANDEJA_INVALIDA
    );
  }

  const client = exigirSupabaseConfigurado();

  const nomeLimpo = params.nome.trim();
  if (!nomeLimpo) {
    throw new Error('Informe o nome do produto.');
  }

  const codTrim = params.codigoReferencia.trim();
  if (codTrim === '99') {
    throw new Error(
      'O código 99 (Produto Diverso) não é permitido na vitrine.'
    );
  }
  const codigoFinal =
    codTrim || `VIT-${Date.now().toString(36).toUpperCase()}`;

  const saldoInicial = Math.round(params.saldoAtual);
  if (saldoInicial < 0 || saldoInicial > LIMITE_MAXIMO_QUANTIDADE_VITRINE) {
    throw new Error(MENSAGEM_LIMITE_MAXIMO_CONTAGEM);
  }
  const minimo = Math.max(0, Math.round(params.estoqueMinimo));
  const ideal = Math.max(minimo + 1, Math.round(params.estoqueIdeal));
  const validacaoEstoque = validarParametrosEstoqueProduto(minimo, ideal);
  if (!validacaoEstoque.valido) {
    throw new Error(
      validacaoEstoque.erro ?? 'Parâmetros de estoque inválidos.'
    );
  }

  let { data: produto, error: errProd } = await client
    .from('produtos')
    .insert({
      codigo_referencia: codigoFinal,
      nome: nomeLimpo,
      categoria: params.categoria,
      origem: params.origem,
      unidade_controle: configBandeja.unidadeControleDb,
      capacidade_bandeja: configBandeja.capacidadeBandeja,
      ativo: true,
    })
    .select('*')
    .single();

  if (
    errProd &&
    configBandeja.capacidadeBandeja === null &&
    ehErroRestricaoNotNullCapacidadeBandeja(errProd)
  ) {
    const tentativaCompativel = await client
      .from('produtos')
      .insert({
        codigo_referencia: codigoFinal,
        nome: nomeLimpo,
        categoria: params.categoria,
        origem: params.origem,
        unidade_controle: configBandeja.unidadeControleDb,
        ativo: true,
      })
      .select('*')
      .single();
    produto = tentativaCompativel.data
      ? { ...tentativaCompativel.data, capacidade_bandeja: null }
      : null;
    errProd = tentativaCompativel.error;
  }

  if (errProd || !produto) {
    throw new Error(
      `Falha ao cadastrar produto: ${errProd?.message ?? 'erro desconhecido'}`
    );
  }

  const { data: estoque, error: errEst } = await client
    .from('estoque_vitrine')
    .insert({
      produto_id: produto.id,
      saldo_atual: saldoInicial,
      estoque_minimo: minimo,
      estoque_ideal: ideal,
    })
    .select('*')
    .single();

  if (errEst || !estoque) {
    throw new Error(
      `Falha ao inicializar estoque da vitrine: ${errEst?.message ?? 'erro desconhecido'}`
    );
  }

  let alertaAberto: AlertaReposicaoRow | null = null;

  if (saldoInicial <= minimo) {
    const nivel: NivelAlertaDb = saldoInicial === 0 ? 'critico' : 'atencao';
    const { data: alerta, error: errAlerta } = await client
      .from('alertas_reposicao')
      .insert({
        produto_id: produto.id,
        nivel,
        status: 'aberto',
        aberto_por: params.usuarioId,
      })
      .select('*')
      .single();

    if (errAlerta) {
      throw new Error(
        `Falha ao criar alerta inicial do produto: ${errAlerta.message}`
      );
    }
    alertaAberto = alerta;
  }

  return {
    produto,
    estoque,
    alertaAberto,
  };
}

/**
 * e.2) Atualiza parâmetros de um produto existente no catálogo e em estoque_vitrine
 * (exclusivo para o perfil 'gestao'), sincronizando alertas de reposição.
 */
export async function atualizarProdutoVitrineNoBanco(
  params: AtualizarProdutoVitrineParams
): Promise<ItemVitrineBancoCombinado> {
  if (params.papelUsuario !== 'gestao') {
    throw new Error(
      'Apenas usuários com papel de gestão podem editar produtos da vitrine.'
    );
  }

  const nomeLimpo = params.nome.trim();
  if (!nomeLimpo) {
    throw new Error('Informe o nome do produto.');
  }

  const codTrim = params.codigoReferencia.trim();
  if (codTrim === '99') {
    throw new Error(
      'O código 99 (Produto Diverso) não é permitido na vitrine.'
    );
  }

  const saldoAtual = Math.round(params.saldoAtual);
  if (saldoAtual < 0 || saldoAtual > LIMITE_MAXIMO_QUANTIDADE_VITRINE) {
    throw new Error(MENSAGEM_LIMITE_MAXIMO_CONTAGEM);
  }
  const minimo = Math.round(params.estoqueMinimo);
  const ideal = Math.round(params.estoqueIdeal);
  const validacao = validarParametrosEstoqueProduto(minimo, ideal);
  if (!validacao.valido) {
    throw new Error(
      validacao.erro ?? 'O estoque mínimo deve ser menor que a meta ideal'
    );
  }

  const configBandeja = normalizarConfiguracaoBandejaProduto({
    setor: params.categoria,
    origem: params.origem,
    unidade: params.unidadeControle,
    capacidadeBandeja: params.capacidadeBandeja,
  });
  if (!configBandeja.valido) {
    throw new Error(
      configBandeja.erro ?? MENSAGEM_CAPACIDADE_BANDEJA_INVALIDA
    );
  }

  const codigoFinal =
    codTrim || `VIT-${Date.now().toString(36).toUpperCase()}`;
  const agoraIso = new Date().toISOString();

  const client = exigirSupabaseConfigurado();

  let { data: produto, error: errProd } = await client
    .from('produtos')
    .update({
      codigo_referencia: codigoFinal,
      nome: nomeLimpo,
      categoria: params.categoria,
      origem: params.origem,
      unidade_controle: configBandeja.unidadeControleDb,
      capacidade_bandeja: configBandeja.capacidadeBandeja,
    })
    .eq('id', params.produtoId)
    .select('*')
    .maybeSingle();

  if (
    errProd &&
    configBandeja.capacidadeBandeja === null &&
    ehErroRestricaoNotNullCapacidadeBandeja(errProd)
  ) {
    const tentativaCompativel = await client
      .from('produtos')
      .update({
        codigo_referencia: codigoFinal,
        nome: nomeLimpo,
        categoria: params.categoria,
        origem: params.origem,
        unidade_controle: configBandeja.unidadeControleDb,
        capacidade_bandeja: 1,
      })
      .eq('id', params.produtoId)
      .select('*')
      .maybeSingle();
    produto = tentativaCompativel.data
      ? { ...tentativaCompativel.data, capacidade_bandeja: null }
      : null;
    errProd = tentativaCompativel.error;
  }

  if (errProd) {
    throw new Error(`Falha ao atualizar produto: ${errProd.message}`);
  }
  if (!produto) {
    throw new Error(
      'Não foi possível atualizar o produto (verifique suas permissões de Gestão).'
    );
  }

  const { data: estoque, error: errEst } = await client
    .from('estoque_vitrine')
    .update({
      saldo_atual: saldoAtual,
      estoque_minimo: minimo,
      estoque_ideal: ideal,
      atualizado_em: agoraIso,
    })
    .eq('produto_id', params.produtoId)
    .select('*')
    .maybeSingle();

  if (errEst || !estoque) {
    throw new Error(
      `Falha ao atualizar parâmetros de estoque: ${errEst?.message ?? 'registro não encontrado'}`
    );
  }

  let alertaAberto: AlertaReposicaoRow | null = null;

  const { data: alertaExistente } = await client
    .from('alertas_reposicao')
    .select('*')
    .eq('produto_id', params.produtoId)
    .eq('status', 'aberto')
    .maybeSingle();

  if (saldoAtual <= minimo) {
    const nivel: NivelAlertaDb = saldoAtual === 0 ? 'critico' : 'atencao';
    if (alertaExistente) {
      const { data: alertaUpd } = await client
        .from('alertas_reposicao')
        .update({ nivel })
        .eq('id', alertaExistente.id)
        .select('*')
        .maybeSingle();
      alertaAberto = alertaUpd ?? { ...alertaExistente, nivel };
    } else {
      const { data: alertaNovo } = await client
        .from('alertas_reposicao')
        .insert({
          produto_id: params.produtoId,
          nivel,
          status: 'aberto',
          aberto_por: params.usuarioId,
        })
        .select('*')
        .maybeSingle();
      alertaAberto = alertaNovo ?? null;
    }
  } else if (alertaExistente) {
    await client
      .from('alertas_reposicao')
      .update({
        status: 'resolvido',
        resolvido_por: params.usuarioId,
        resolvido_em: agoraIso,
      })
      .eq('id', alertaExistente.id);
    alertaAberto = null;
  }

  return {
    produto,
    estoque,
    alertaAberto,
  };
}

/**
 * e.3) Remove um produto da vitrine via desativação lógica direta (ativo: false),
 * exclusiva para o perfil 'gestao', preservando 100% do histórico auditável em
 * conferencias_vitrine e reposicoes_vitrine sem disparar chamadas DELETE (zero erro 403)
 * e encerrando imediatamente eventuais alertas abertos.
 */
export async function removerProdutoVitrineNoBanco(
  params: RemoverProdutoVitrineParams
): Promise<void> {
  if (params.papelUsuario !== 'gestao') {
    throw new Error(
      'Apenas usuários com papel de gestão podem remover produtos da vitrine.'
    );
  }

  const client = exigirSupabaseConfigurado();
  const agoraIso = new Date().toISOString();

  // 1) Encerra alertas abertos via UPDATE direto (sem DELETE / zero 403 Forbidden)
  const { error: errResAlertas } = await client
    .from('alertas_reposicao')
    .update({
      status: 'resolvido',
      resolvido_por: params.usuarioId,
      resolvido_em: agoraIso,
    })
    .eq('produto_id', params.produtoId)
    .eq('status', 'aberto');

  if (errResAlertas) {
    throw new Error(
      `Falha ao encerrar alertas do produto: ${errResAlertas.message}`
    );
  }

  // 2) Soft-delete direto em public.produtos liberando o codigo_referencia
  const sufixoInativo = `INA-${Date.now().toString(36).toUpperCase()}-${params.produtoId
    .slice(0, 6)
    .toUpperCase()}`;
  const { data: desativados, error: errSoft } = await client
    .from('produtos')
    .update({
      ativo: false,
      codigo_referencia: sufixoInativo,
    })
    .eq('id', params.produtoId)
    .select('id');

  if (errSoft) {
    throw new Error(
      `Falha ao remover produto da vitrine: ${errSoft.message}`
    );
  }

  if (desativados && desativados.length > 0) {
    return;
  }

  // Verifica se o produto ainda permanece ativo (ex.: bloqueio de permissão RLS)
  const { data: aindaAtivo } = await client
    .from('produtos')
    .select('id')
    .eq('id', params.produtoId)
    .eq('ativo', true)
    .maybeSingle();

  if (aindaAtivo) {
    throw new Error(
      'Sem permissão para remover este produto. Apenas a Gestão pode alterar o catálogo.'
    );
  }
}

/**
 * f) Envia sinal de Broadcast imediato para todas as outras janelas/aparelhos conectados
 * sempre que uma gravação no banco terminar com sucesso.
 */
export async function notificarMudancaVitrineBroadcast(
  payload: BroadcastVitrinePayload
): Promise<void> {
  if (!supabaseConfigurado || !supabase) {
    return;
  }

  try {
    if (canalBroadcastAtivo && canalBroadcastAtivo.state === 'joined') {
      const status = await canalBroadcastAtivo.send({
        type: 'broadcast',
        event: EVENTO_BROADCAST_VITRINE,
        payload,
      });
      if (status === 'ok') {
        return;
      }
    }

    if (canalBroadcastAtivo) {
      await canalBroadcastAtivo.httpSend(EVENTO_BROADCAST_VITRINE, payload);
      return;
    }

    const canalTemp = supabase.channel(NOME_CANAL_BROADCAST, {
      config: { broadcast: { self: false } },
    });
    await canalTemp.httpSend(EVENTO_BROADCAST_VITRINE, payload);
    await supabase.removeChannel(canalTemp);
  } catch (err) {
    console.info('[Vitra Realtime]', NOME_CANAL_BROADCAST, 'SEND_ERROR', err ?? '');
  }
}

/**
 * g) Assina canais Supabase Realtime:
 * 1) Canal exclusivo por montagem para postgres_changes ('*') em estoque_vitrine, alertas_reposicao e produtos.
 * 2) Canal compartilhado de Broadcast ('vitra-sync-broadcast') escutando 'vitrine_mudou'.
 */
export function assinarVitrineTempoReal(
  callbacks: CallbacksVitrineTempoReal
): (() => void) | null {
  if (!supabaseConfigurado || !supabase) {
    return null;
  }

  const client = supabase;
  let cancelado = false;
  let canalDb: RealtimeChannel | null = null;
  let canalBroadcast: RealtimeChannel | null = null;

  const {
    data: { subscription: authSubscription },
  } = client.auth.onAuthStateChange((_event, session) => {
    if (session?.access_token) {
      void client.realtime.setAuth(session.access_token);
    }
  });

  void (async () => {
    try {
      const {
        data: { session },
      } = await client.auth.getSession();

      if (cancelado) return;

      if (session?.access_token) {
        await client.realtime.setAuth(session.access_token);
      }

      if (cancelado) return;

      const nomeCanalDb = `vitra-db-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 6)}`;

      canalDb = client
        .channel(nomeCanalDb)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'estoque_vitrine',
          },
          (payload) => {
            callbacks.onEstoqueChange?.(
              payload as RealtimePostgresChangesPayload<EstoqueVitrineRow>
            );
            callbacks.onSyncNecessario?.();
          }
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'alertas_reposicao',
          },
          (payload) => {
            callbacks.onAlertaChange?.(
              payload as RealtimePostgresChangesPayload<AlertaReposicaoRow>
            );
            callbacks.onSyncNecessario?.();
          }
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'produtos',
          },
          (payload) => {
            callbacks.onProdutoChange?.(
              payload as RealtimePostgresChangesPayload<ProdutoRow>
            );
            callbacks.onSyncNecessario?.();
          }
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'conferencias_vitrine',
          },
          (payload) => {
            callbacks.onConferenciaChange?.(
              payload as RealtimePostgresChangesPayload<ConferenciaVitrineRow>
            );
            callbacks.onSyncNecessario?.();
          }
        )
        .subscribe((status, err) => {
          console.info('[Vitra Realtime]', nomeCanalDb, status, err ?? '');
        });

      if (canalBroadcastAtivo) {
        await client.removeChannel(canalBroadcastAtivo);
        if (cancelado) return;
      }

      canalBroadcast = client
        .channel(NOME_CANAL_BROADCAST, {
          config: {
            broadcast: {
              self: false,
            },
          },
        })
        .on<BroadcastVitrinePayload>(
          'broadcast',
          { event: EVENTO_BROADCAST_VITRINE },
          (mensagem) => {
            if (mensagem?.payload) {
              callbacks.onBroadcastChange?.(mensagem.payload);
            }
            callbacks.onSyncNecessario?.();
          }
        )
        .subscribe((status, err) => {
          console.info(
            '[Vitra Realtime]',
            NOME_CANAL_BROADCAST,
            status,
            err ?? ''
          );
        });

      canalBroadcastAtivo = canalBroadcast;
    } catch (err) {
      console.info('[Vitra Realtime]', 'INIT_ERROR', 'CHANNEL_ERROR', err ?? '');
    }
  })();

  return () => {
    cancelado = true;
    authSubscription.unsubscribe();
    if (canalDb) {
      void client.removeChannel(canalDb);
    }
    if (canalBroadcast) {
      if (canalBroadcastAtivo === canalBroadcast) {
        canalBroadcastAtivo = null;
      }
      void client.removeChannel(canalBroadcast);
    }
  };
}
