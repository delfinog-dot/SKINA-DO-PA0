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
  codificarCodigoReferenciaSetorLegado,
  criarErroOperacionalSupabase,
  deveSincronizarSaldoAoVivoNaContagem,
  diagnosticarErroSupabase,
  LIMITE_MAXIMO_QUANTIDADE_VITRINE,
  MENSAGEM_CAPACIDADE_BANDEJA_INVALIDA,
  MENSAGEM_LIMITE_MAXIMO_CONTAGEM,
  MENSAGEM_LIMITE_MAXIMO_REPOSICAO,
  normalizarConfiguracaoBandejaProduto,
  validarParametrosEstoqueProduto,
  validarQuantidadeContagemVitrine,
  validarQuantidadeReposicaoVitrine,
  type HistoricoConferenciaVitrine,
  type LinhaConferenciaParaAgrupar,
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
  atualizarSaldoAoVivo?: boolean;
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
  alertaId?: string | null;
  abertoPor?: string;
  nivel?: NivelAlertaDb;
  turno?: TurnoConferenciaVitrine;
  horarioConclusao?: string;
  descricao?: string;
  dataReferencia?: string;
  registradoEm?: string;
  pesoReferenciaKg?: number | null;
  basePesoReferencia?: 'un' | 'bdj' | null;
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

export { diagnosticarErroSupabase };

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
    throw criarErroOperacionalSupabase(
      error,
      'Não foi possível consultar o perfil do usuário'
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
    throw criarErroOperacionalSupabase(
      resProdutos.error,
      'Falha ao carregar catálogo da vitrine'
    );
  }
  if (resEstoques.error) {
    throw criarErroOperacionalSupabase(
      resEstoques.error,
      'Falha ao carregar saldos da vitrine'
    );
  }
  if (resAlertas.error) {
    throw criarErroOperacionalSupabase(
      resAlertas.error,
      'Falha ao carregar alertas de reposição'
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
const TAMANHO_PAGINA_CONFERENCIAS = 1000;
const MAX_PAGINAS_CONFERENCIAS = 12;

export interface OpcoesCarregarConferencias {
  desdeIso?: string;
  maxPaginas?: number;
}

export async function carregarUltimasConferenciasNoBanco(
  limite: number = 300,
  opcoes?: OpcoesCarregarConferencias
): Promise<HistoricoConferenciaVitrine[]> {
  const client = exigirSupabaseConfigurado();
  const maxPaginas = Math.max(
    1,
    Math.min(MAX_PAGINAS_CONFERENCIAS, opcoes?.maxPaginas ?? 6)
  );
  const metaMinimaLinhas = Math.max(
    TAMANHO_PAGINA_CONFERENCIAS,
    limite * 12
  );

  interface LinhaRelacionalBruta {
    id: string;
    produto_id: string;
    usuario_id: string;
    quantidade_digitada: number;
    criado_em: string;
    usuarios?:
      | { nome: string; papel: PapelUsuarioDb }
      | Array<{ nome: string; papel: PapelUsuarioDb }>
      | null;
    produtos?:
      | { nome: string; unidade_controle: UnidadeControleDb }
      | Array<{ nome: string; unidade_controle: UnidadeControleDb }>
      | null;
  }

  const acumuladasRelacionais: LinhaRelacionalBruta[] = [];
  let falhaJoinRelacional = false;

  for (let pagina = 0; pagina < maxPaginas; pagina += 1) {
    const inicio = pagina * TAMANHO_PAGINA_CONFERENCIAS;
    const fim = inicio + TAMANHO_PAGINA_CONFERENCIAS - 1;

    let query = client
      .from('conferencias_vitrine')
      .select(
        'id, produto_id, usuario_id, quantidade_digitada, criado_em, usuarios(nome, papel), produtos(nome, unidade_controle)'
      )
      .order('criado_em', { ascending: false })
      .order('id', { ascending: false });

    if (opcoes?.desdeIso) {
      query = query.gte('criado_em', opcoes.desdeIso);
    }

    const { data: paginaDados, error: errJoin } = await query.range(inicio, fim);

    if (errJoin) {
      falhaJoinRelacional = true;
      break;
    }

    const recebidas = (paginaDados ?? []) as LinhaRelacionalBruta[];
    acumuladasRelacionais.push(...recebidas);

    if (recebidas.length < TAMANHO_PAGINA_CONFERENCIAS) {
      break;
    }

    if (!opcoes?.desdeIso && acumuladasRelacionais.length >= metaMinimaLinhas) {
      const ultimaDaBorda = recebidas[recebidas.length - 1];
      if (ultimaDaBorda) {
        const tsBorda = new Date(ultimaDaBorda.criado_em).getTime();
        if (Number.isFinite(tsBorda)) {
          const limiteInferiorBordaIso = new Date(
            tsBorda - 60_000
          ).toISOString();
          const { data: complementoBorda } = await client
            .from('conferencias_vitrine')
            .select(
              'id, produto_id, usuario_id, quantidade_digitada, criado_em, usuarios(nome, papel), produtos(nome, unidade_controle)'
            )
            .gte('criado_em', limiteInferiorBordaIso)
            .lte('criado_em', ultimaDaBorda.criado_em)
            .order('criado_em', { ascending: false })
            .order('id', { ascending: false })
            .range(0, 299);

          if (complementoBorda && complementoBorda.length > 0) {
            const idsJaLidos = new Set(acumuladasRelacionais.map((r) => r.id));
            for (const extra of complementoBorda as LinhaRelacionalBruta[]) {
              if (!idsJaLidos.has(extra.id)) {
                acumuladasRelacionais.push(extra);
              }
            }
          }
        }
      }
      break;
    }
  }

  if (!falhaJoinRelacional) {
    const vistos = new Set<string>();
    const linhasEnriquecidas: LinhaConferenciaParaAgrupar[] = [];
    for (const c of acumuladasRelacionais) {
      if (vistos.has(c.id)) continue;
      vistos.add(c.id);
      const u = Array.isArray(c.usuarios) ? c.usuarios[0] : c.usuarios;
      const p = Array.isArray(c.produtos) ? c.produtos[0] : c.produtos;
      linhasEnriquecidas.push({
        id: c.id,
        usuarioId: c.usuario_id,
        responsavelNome: u?.nome ?? 'Equipe Skina do Pão',
        responsavelPapel: u?.papel,
        produtoId: c.produto_id,
        produtoNome: p?.nome ?? 'Produto',
        unidade: rotuloCurtoUnidade(p?.unidade_controle ?? 'unidade'),
        quantidadeDigitada: c.quantidade_digitada,
        criadoEm: c.criado_em,
      });
    }

    return agruparConferenciasPorLote(linhasEnriquecidas, limite);
  }

  // Fallback resiliente paginado caso o cache de relacionamentos do PostgREST não esteja atualizado
  const brutasAcumuladas: ConferenciaVitrineRow[] = [];
  for (let pagina = 0; pagina < maxPaginas; pagina += 1) {
    const inicio = pagina * TAMANHO_PAGINA_CONFERENCIAS;
    const fim = inicio + TAMANHO_PAGINA_CONFERENCIAS - 1;

    let queryBruta = client
      .from('conferencias_vitrine')
      .select('*')
      .order('criado_em', { ascending: false })
      .order('id', { ascending: false });

    if (opcoes?.desdeIso) {
      queryBruta = queryBruta.gte('criado_em', opcoes.desdeIso);
    }

    const { data: paginaBruta, error: errBrutas } = await queryBruta.range(
      inicio,
      fim
    );

    if (errBrutas) {
      throw criarErroOperacionalSupabase(
        errBrutas,
        'Falha ao carregar histórico de conferências'
      );
    }

    const recebidas = paginaBruta ?? [];
    brutasAcumuladas.push(...recebidas);

    if (
      recebidas.length < TAMANHO_PAGINA_CONFERENCIAS ||
      (!opcoes?.desdeIso && brutasAcumuladas.length >= metaMinimaLinhas)
    ) {
      break;
    }
  }

  if (brutasAcumuladas.length === 0) {
    return [];
  }

  const usuarioIds = Array.from(
    new Set(brutasAcumuladas.map((b) => b.usuario_id))
  );
  const produtoIds = Array.from(
    new Set(brutasAcumuladas.map((b) => b.produto_id))
  );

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

  const vistosBrutas = new Set<string>();
  const linhasEnriquecidas: LinhaConferenciaParaAgrupar[] = [];
  for (const c of brutasAcumuladas) {
    if (vistosBrutas.has(c.id)) continue;
    vistosBrutas.add(c.id);
    const prod = mapaProdutos.get(c.produto_id);
    const usu = mapaUsuarios.get(c.usuario_id);
    linhasEnriquecidas.push({
      id: c.id,
      usuarioId: c.usuario_id,
      responsavelNome: usu?.nome ?? 'Equipe Skina do Pão',
      responsavelPapel: usu?.papel,
      produtoId: c.produto_id,
      produtoNome: prod?.nome ?? 'Produto',
      unidade: rotuloCurtoUnidade(prod?.unidade_controle ?? 'unidade'),
      quantidadeDigitada: c.quantidade_digitada,
      criadoEm: c.criado_em,
    });
  }

  return agruparConferenciasPorLote(linhasEnriquecidas, limite);
}

/**
 * Sincroniza alertas_reposicao para um produto com base no saldo e no estoque mínimo,
 * tratando colisões concorrentes (código 23505 no índice parcial único idx_alerta_ativo_unico)
 * com fallback seguro para UPDATE na linha aberta existente.
 */
async function sincronizarAlertaPorSaldoNoBanco(params: {
  client: ReturnType<typeof exigirSupabaseConfigurado>;
  produtoId: string;
  usuarioId: string;
  saldoAtual: number;
  estoqueMinimo: number;
  agoraIso: string;
}): Promise<AlertaReposicaoRow | null> {
  const { client, produtoId, usuarioId, saldoAtual, estoqueMinimo, agoraIso } =
    params;

  if (saldoAtual > estoqueMinimo) {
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
      throw criarErroOperacionalSupabase(
        errResolve,
        'Falha ao encerrar alerta de reposição'
      );
    }
    return null;
  }

  const nivel: NivelAlertaDb = saldoAtual === 0 ? 'critico' : 'atencao';

  const { data: alertaAberto, error: errBuscaAlerta } = await client
    .from('alertas_reposicao')
    .select('*')
    .eq('produto_id', produtoId)
    .eq('status', 'aberto')
    .maybeSingle();

  if (errBuscaAlerta) {
    throw criarErroOperacionalSupabase(
      errBuscaAlerta,
      'Falha ao verificar alerta ativo'
    );
  }

  if (alertaAberto) {
    if (alertaAberto.nivel === nivel) {
      return alertaAberto;
    }
    const { data: atualizado, error: errUpdAlerta } = await client
      .from('alertas_reposicao')
      .update({ nivel })
      .eq('id', alertaAberto.id)
      .select('*')
      .maybeSingle();

    if (errUpdAlerta) {
      throw criarErroOperacionalSupabase(
        errUpdAlerta,
        'Falha ao atualizar nível do alerta'
      );
    }
    return atualizado ?? { ...alertaAberto, nivel };
  }

  const { data: inserido, error: errInsAlerta } = await client
    .from('alertas_reposicao')
    .insert({
      produto_id: produtoId,
      nivel,
      status: 'aberto',
      aberto_por: usuarioId,
    })
    .select('*')
    .single();

  if (!errInsAlerta && inserido) {
    return inserido;
  }

  // Fallback resiliente quando outra sessão abriu alerta para o mesmo produto no mesmo instante (HTTP 409 / 23505)
  if (errInsAlerta?.code === '23505') {
    const { data: concorrente, error: errConcorrente } = await client
      .from('alertas_reposicao')
      .select('*')
      .eq('produto_id', produtoId)
      .eq('status', 'aberto')
      .maybeSingle();

    if (errConcorrente) {
      throw criarErroOperacionalSupabase(
        errConcorrente,
        'Falha ao recuperar alerta aberto concorrente'
      );
    }

    if (concorrente) {
      if (concorrente.nivel === nivel || concorrente.nivel === 'critico') {
        return concorrente;
      }
      const { data: atualizadoConc, error: errUpdConc } = await client
        .from('alertas_reposicao')
        .update({ nivel })
        .eq('id', concorrente.id)
        .select('*')
        .maybeSingle();

      if (errUpdConc) {
        throw criarErroOperacionalSupabase(
          errUpdConc,
          'Falha ao sincronizar nível do alerta concorrente'
        );
      }
      return atualizadoConc ?? { ...concorrente, nivel };
    }
  }

  throw criarErroOperacionalSupabase(
    errInsAlerta,
    'Falha ao abrir alerta de reposição'
  );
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
  atualizarSaldoAoVivo,
}: RegistrarContagemDigitadaParams): Promise<{
  conferencia: ConferenciaVitrineRow;
  saldoAoVivoAtualizado: boolean;
}> {
  const client = exigirSupabaseConfigurado();

  const validacaoQtd = validarQuantidadeContagemVitrine(quantidadeDigitada);
  if (!validacaoQtd.valido || validacaoQtd.quantidade === null) {
    throw new Error(validacaoQtd.erro ?? MENSAGEM_LIMITE_MAXIMO_CONTAGEM);
  }

  const validacaoSaldoAnterior = validarQuantidadeContagemVitrine(saldoAnterior);
  if (
    !validacaoSaldoAnterior.valido ||
    validacaoSaldoAnterior.quantidade === null
  ) {
    throw new Error(
      validacaoSaldoAnterior.erro ?? MENSAGEM_LIMITE_MAXIMO_CONTAGEM
    );
  }

  const qtdSegura = validacaoQtd.quantidade;
  const deveAtualizarAoVivo =
    atualizarSaldoAoVivo ??
    deveSincronizarSaldoAoVivoNaContagem(dataReferencia);

  const agoraIso = new Date().toISOString();
  const criadoEmConferencia =
    criadoEm ??
    (dataReferencia
      ? comporTimestampDataContagemLocal(dataReferencia)
      : agoraIso);

  const { data: conferenciasRpc, error: errorRpc } = await client.rpc(
    'vitra_registrar_contagem_lote',
    {
      p_itens: [{ produto_id: produtoId, quantidade: qtdSegura }],
      p_criado_em: criadoEmConferencia,
      p_atualizar_saldo: deveAtualizarAoVivo,
    }
  );
  if (!errorRpc) {
    const conferenciaRpc = conferenciasRpc?.[0];
    if (!conferenciaRpc) {
      throw new Error('A operação atômica não retornou a conferência salva.');
    }
    return {
      conferencia: conferenciaRpc,
      saldoAoVivoAtualizado: deveAtualizarAoVivo,
    };
  }
  if (errorRpc.code !== 'PGRST202' && errorRpc.code !== '42883') {
    throw criarErroOperacionalSupabase(
      errorRpc,
      'Falha ao registrar conferência da vitrine'
    );
  }

  let baseSaldoAnterior = saldoAnterior;
  if (!deveAtualizarAoVivo) {
    const { data: anteriorRetroativo } = await client
      .from('conferencias_vitrine')
      .select('quantidade_digitada')
      .eq('produto_id', produtoId)
      .lt('criado_em', criadoEmConferencia)
      .order('criado_em', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (anteriorRetroativo?.quantidade_digitada !== undefined) {
      baseSaldoAnterior = anteriorRetroativo.quantidade_digitada;
    } else {
      baseSaldoAnterior = qtdSegura;
    }
  }

  const anteriorSeguro = Math.min(
    LIMITE_MAXIMO_QUANTIDADE_VITRINE,
    Math.max(0, Math.round(baseSaldoAnterior))
  );
  const diferenca = qtdSegura - anteriorSeguro;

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
    throw criarErroOperacionalSupabase(
      errConf,
      'Falha ao registrar conferência da vitrine'
    );
  }

  if (!deveAtualizarAoVivo) {
    return { conferencia, saldoAoVivoAtualizado: false };
  }

  const { data: estoqueAtualizado, error: errEstoque } = await client
    .from('estoque_vitrine')
    .update({
      saldo_atual: qtdSegura,
      atualizado_em: agoraIso,
    })
    .eq('produto_id', produtoId)
    .select('id')
    .maybeSingle();

  if (errEstoque) {
    throw criarErroOperacionalSupabase(
      errEstoque,
      'Falha ao atualizar saldo na vitrine'
    );
  }
  if (!estoqueAtualizado) {
    throw new Error(
      'Registro de saldo da vitrine não encontrado para este produto. Solicite à Gestão revisar o cadastro do item.'
    );
  }

  await sincronizarAlertaPorSaldoNoBanco({
    client,
    produtoId,
    usuarioId,
    saldoAtual: qtdSegura,
    estoqueMinimo,
    agoraIso,
  });

  return { conferencia, saldoAoVivoAtualizado: true };
}

export async function registrarContagemLoteNoBanco({
  itens,
  criadoEm,
  atualizarSaldo,
}: {
  itens: ReadonlyArray<{ produtoId: string; quantidade: number }>;
  criadoEm: string;
  atualizarSaldo: boolean;
}): Promise<{ conferencias: ConferenciaVitrineRow[]; rpcDisponivel: boolean }> {
  const client = exigirSupabaseConfigurado();
  const itensValidos = itens.map((item) => ({
    produto_id: item.produtoId,
    quantidade: item.quantidade,
  }));
  const { data, error } = await client.rpc(
    'vitra_registrar_contagem_lote',
    {
      p_itens: itensValidos,
      p_criado_em: criadoEm,
      p_atualizar_saldo: atualizarSaldo,
    }
  );

  if (!error) {
    return {
      conferencias: (data as ConferenciaVitrineRow[] | null) ?? [],
      rpcDisponivel: true,
    };
  }
  if (error.code !== 'PGRST202' && error.code !== '42883') {
    throw criarErroOperacionalSupabase(
      error,
      'Falha ao registrar contagem em lote'
    );
  }
  return { conferencias: [], rpcDisponivel: false };
}

const MAX_TENTATIVAS_REPOSICAO_OTIMISTA = 5;

/**
 * d) Registra reposição na vitrine vinculando eventual alerta aberto,
 * soma quantidadeReposta ao saldoAtual com controle otimista de concorrência
 * (.eq('saldo_atual', saldoAtualLido)) para evitar Lost Update e resolve o alerta
 * quando novoSaldo > estoqueMinimo.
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

  const validacaoRepor = validarQuantidadeReposicaoVitrine(quantidadeReposta);
  if (!validacaoRepor.valido || validacaoRepor.quantidade === null) {
    throw new Error(validacaoRepor.erro ?? MENSAGEM_LIMITE_MAXIMO_REPOSICAO);
  }

  const qtdRepostaSegura = validacaoRepor.quantidade;

  const { data: novoSaldoRpc, error: errorRpc } = await client.rpc(
    'vitra_registrar_reposicao',
    {
      p_produto_id: produtoId,
      p_quantidade: qtdRepostaSegura,
    }
  );
  if (!errorRpc && typeof novoSaldoRpc === 'number') {
    return {
      reposicao: null as unknown as ReposicaoVitrineRow,
      novoSaldo: novoSaldoRpc,
    };
  }
  if (
    errorRpc &&
    errorRpc.code !== 'PGRST202' &&
    errorRpc.code !== '42883'
  ) {
    throw criarErroOperacionalSupabase(
      errorRpc,
      'Falha ao registrar reposição na vitrine'
    );
  }

  const { data: alertaAberto, error: errAlertaBusca } = await client
    .from('alertas_reposicao')
    .select('id, nivel')
    .eq('produto_id', produtoId)
    .eq('status', 'aberto')
    .maybeSingle();

  if (errAlertaBusca) {
    throw criarErroOperacionalSupabase(
      errAlertaBusca,
      'Falha ao consultar alerta antes da reposição'
    );
  }

  let novoSaldoConfirmado: number | null = null;
  let minimoEfetivo = estoqueMinimo;
  let saldoAntesDaReposicao = Math.max(0, Math.round(saldoAtual));

  for (
    let tentativa = 0;
    tentativa < MAX_TENTATIVAS_REPOSICAO_OTIMISTA;
    tentativa += 1
  ) {
    const { data: estoqueDb, error: errLeituraEstoque } = await client
      .from('estoque_vitrine')
      .select('id, saldo_atual, estoque_minimo')
      .eq('produto_id', produtoId)
      .maybeSingle();

    if (errLeituraEstoque) {
      throw criarErroOperacionalSupabase(
        errLeituraEstoque,
        'Falha ao consultar saldo atual antes da reposição'
      );
    }

    if (!estoqueDb) {
      throw new Error(
        `Registro de saldo da vitrine não encontrado para este produto (saldo esperado: ${Math.max(
          0,
          Math.round(saldoAtual)
        )}). Solicite à Gestão revisar o cadastro do item.`
      );
    }

    const saldoAtualLido = Math.max(0, Math.round(estoqueDb.saldo_atual));
    saldoAntesDaReposicao = saldoAtualLido;
    minimoEfetivo = estoqueDb.estoque_minimo;

    const candidatoSaldo = saldoAtualLido + qtdRepostaSegura;
    if (candidatoSaldo > LIMITE_MAXIMO_QUANTIDADE_VITRINE) {
      throw new Error(
        `O saldo na vitrine não pode ultrapassar ${LIMITE_MAXIMO_QUANTIDADE_VITRINE} (saldo atual: ${saldoAtualLido}).`
      );
    }

    const agoraTentativaIso = new Date().toISOString();
    const { data: linhaAtualizada, error: errEstoque } = await client
      .from('estoque_vitrine')
      .update({
        saldo_atual: candidatoSaldo,
        atualizado_em: agoraTentativaIso,
      })
      .eq('produto_id', produtoId)
      .eq('saldo_atual', estoqueDb.saldo_atual)
      .select('id, saldo_atual, estoque_minimo')
      .maybeSingle();

    if (errEstoque) {
      throw criarErroOperacionalSupabase(
        errEstoque,
        'Falha ao atualizar saldo após reposição'
      );
    }

    if (linhaAtualizada) {
      novoSaldoConfirmado = linhaAtualizada.saldo_atual;
      minimoEfetivo = linhaAtualizada.estoque_minimo;
      break;
    }
    // Conflito concorrente detectado (outra sessão alterou saldo_atual entre o SELECT e o UPDATE):
    // repete a leitura do novo saldo_atual para somar sem sobrescrever a sessão concorrente.
  }

  if (novoSaldoConfirmado === null) {
    throw new Error(
      'Conflito de atualização simultânea no saldo deste produto. Tente confirmar a reposição novamente.'
    );
  }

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
    if (novoSaldoConfirmado !== null) {
      await client
        .from('estoque_vitrine')
        .update({ saldo_atual: saldoAntesDaReposicao })
        .eq('produto_id', produtoId)
        .eq('saldo_atual', novoSaldoConfirmado);
    }
    throw criarErroOperacionalSupabase(
      errRep,
      'Falha ao registrar reposição na vitrine'
    );
  }

  if (novoSaldoConfirmado > minimoEfetivo) {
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
      throw criarErroOperacionalSupabase(
        errResolve,
        'Falha ao resolver alerta após reposição'
      );
    }
  } else if (alertaAberto) {
    const novoNivel: NivelAlertaDb =
      novoSaldoConfirmado === 0 ? 'critico' : 'atencao';
    if (alertaAberto.nivel !== novoNivel) {
      const { error: errUpdNivel } = await client
        .from('alertas_reposicao')
        .update({ nivel: novoNivel })
        .eq('id', alertaAberto.id);

      if (errUpdNivel) {
        throw criarErroOperacionalSupabase(
          errUpdNivel,
          'Falha ao atualizar nível do alerta após reposição'
        );
      }
    }
  }

  return { reposicao, novoSaldo: novoSaldoConfirmado };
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
    throw criarErroOperacionalSupabase(
      errBusca,
      'Falha ao verificar alerta de reposição'
    );
  }

  if (existente) {
    const nivelAlvo: NivelAlertaDb =
      existente.nivel === 'critico' || nivel === 'critico'
        ? 'critico'
        : 'atencao';
    const nivelElevado =
      existente.nivel === 'atencao' && nivelAlvo === 'critico';

    const { data: atualizado, error: errUpd } = await client
      .from('alertas_reposicao')
      .update({ nivel: nivelAlvo })
      .eq('id', existente.id)
      .select('*')
      .single();

    if (errUpd || !atualizado) {
      throw criarErroOperacionalSupabase(
        errUpd,
        'Falha ao atualizar solicitação de reposição no banco'
      );
    }

    return { alerta: atualizado, jaExistia: true, nivelElevado };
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
      const { data: concorrente, error: errConc } = await client
        .from('alertas_reposicao')
        .select('*')
        .eq('produto_id', produtoId)
        .eq('status', 'aberto')
        .maybeSingle();
      if (errConc) {
        throw criarErroOperacionalSupabase(
          errConc,
          'Falha ao recuperar alerta aberto concorrente'
        );
      }
      if (concorrente) {
        const nivelConcAlvo: NivelAlertaDb =
          concorrente.nivel === 'critico' || nivel === 'critico'
            ? 'critico'
            : 'atencao';
        const nivelConcElevado =
          concorrente.nivel === 'atencao' && nivelConcAlvo === 'critico';
        const { data: promovido, error: errProm } = await client
          .from('alertas_reposicao')
          .update({ nivel: nivelConcAlvo })
          .eq('id', concorrente.id)
          .select('*')
          .single();
        if (errProm) {
          throw criarErroOperacionalSupabase(
            errProm,
            'Falha ao sincronizar solicitação de reposição concorrente'
          );
        }
        return {
          alerta: promovido ?? { ...concorrente, nivel: nivelConcAlvo },
          jaExistia: true,
          nivelElevado: nivelConcElevado,
        };
      }
    }
    throw criarErroOperacionalSupabase(
      errInsert,
      'Falha ao sinalizar reposição no banco'
    );
  }

  if (!criado) {
    throw new Error('Falha ao sinalizar reposição no banco.');
  }

  return { alerta: criado, jaExistia: false, nivelElevado: false };
}

function ehErroConstraintCategoriaSetorLegado(
  erro?: { code?: string; message?: string } | null
): boolean {
  if (!erro) return false;
  const msg = (erro.message ?? '').toLowerCase();
  return (
    (erro.code === '23514' || msg.includes('check constraint')) &&
    msg.includes('categoria')
  );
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
  if (/^0*99$/.test(codTrim)) {
    throw new Error(
      'O código 99 (Produto Diverso) não é permitido na vitrine.'
    );
  }
  const codigoFinal =
    codTrim || `VIT-${Date.now().toString(36).toUpperCase()}`;

  const validacaoSaldoInicial = validarQuantidadeContagemVitrine(
    params.saldoAtual
  );
  if (
    !validacaoSaldoInicial.valido ||
    validacaoSaldoInicial.quantidade === null
  ) {
    throw new Error(
      validacaoSaldoInicial.erro ?? MENSAGEM_LIMITE_MAXIMO_CONTAGEM
    );
  }
  const saldoInicial = validacaoSaldoInicial.quantidade;
  const validacaoEstoque = validarParametrosEstoqueProduto(
    params.estoqueMinimo,
    params.estoqueIdeal
  );
  if (!validacaoEstoque.valido) {
    throw new Error(
      validacaoEstoque.erro ?? 'Parâmetros de estoque inválidos.'
    );
  }
  const minimo = params.estoqueMinimo;
  const ideal = params.estoqueIdeal;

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
    (params.categoria === 'tapioca_lanches' || params.categoria === 'frios') &&
    ehErroConstraintCategoriaSetorLegado(errProd)
  ) {
    const codigoSetorCodificado = codificarCodigoReferenciaSetorLegado(
      codTrim,
      params.categoria
    );
    const tentativaLegada = await client
      .from('produtos')
      .insert({
        codigo_referencia: codigoSetorCodificado,
        nome: nomeLimpo,
        categoria: 'outros',
        origem: params.origem,
        unidade_controle: configBandeja.unidadeControleDb,
        capacidade_bandeja: configBandeja.capacidadeBandeja,
        ativo: true,
      })
      .select('*')
      .single();
    produto = tentativaLegada.data;
    errProd = tentativaLegada.error;
  }

  if (errProd || !produto) {
    throw criarErroOperacionalSupabase(
      errProd,
      'Falha ao cadastrar produto'
    );
  }

  const { data: estoque, error: errEst } = await client
    .from('estoque_vitrine')
    .upsert(
      {
        produto_id: produto.id,
        saldo_atual: saldoInicial,
        estoque_minimo: minimo,
        estoque_ideal: ideal,
      },
      { onConflict: 'produto_id' }
    )
    .select('*')
    .single();

  if (errEst || !estoque) {
    // Rollback lógico imediato para nunca deixar produto órfão sem estoque_vitrine ativo na vitrine
    const sufixoRollback = `INA-ERR-${Date.now().toString(36).toUpperCase()}-${produto.id
      .slice(0, 6)
      .toUpperCase()}`;
    await client
      .from('produtos')
      .update({
        ativo: false,
        codigo_referencia: sufixoRollback,
      })
      .eq('id', produto.id);

    throw new Error(
      `Falha ao inicializar estoque da vitrine (cadastro revertido com segurança): ${errEst?.message ?? 'erro desconhecido'}`
    );
  }

  const alertaAberto = await sincronizarAlertaPorSaldoNoBanco({
    client,
    produtoId: produto.id,
    usuarioId: params.usuarioId,
    saldoAtual: saldoInicial,
    estoqueMinimo: minimo,
    agoraIso: new Date().toISOString(),
  });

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
  if (/^0*99$/.test(codTrim)) {
    throw new Error(
      'O código 99 (Produto Diverso) não é permitido na vitrine.'
    );
  }

  const validacaoSaldoAtual = validarQuantidadeContagemVitrine(
    params.saldoAtual
  );
  if (!validacaoSaldoAtual.valido || validacaoSaldoAtual.quantidade === null) {
    throw new Error(
      validacaoSaldoAtual.erro ?? MENSAGEM_LIMITE_MAXIMO_CONTAGEM
    );
  }
  const saldoAtual = validacaoSaldoAtual.quantidade;
  const validacao = validarParametrosEstoqueProduto(
    params.estoqueMinimo,
    params.estoqueIdeal
  );
  if (!validacao.valido) {
    throw new Error(
      validacao.erro ?? 'O estoque mínimo deve ser menor que a meta ideal'
    );
  }
  const minimo = params.estoqueMinimo;
  const ideal = params.estoqueIdeal;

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
    (params.categoria === 'tapioca_lanches' || params.categoria === 'frios') &&
    ehErroConstraintCategoriaSetorLegado(errProd)
  ) {
    const codigoSetorCodificado = codificarCodigoReferenciaSetorLegado(
      codTrim,
      params.categoria
    );
    const tentativaLegada = await client
      .from('produtos')
      .update({
        codigo_referencia: codigoSetorCodificado,
        nome: nomeLimpo,
        categoria: 'outros',
        origem: params.origem,
        unidade_controle: configBandeja.unidadeControleDb,
        capacidade_bandeja: configBandeja.capacidadeBandeja,
      })
      .eq('id', params.produtoId)
      .select('*')
      .maybeSingle();
    produto = tentativaLegada.data;
    errProd = tentativaLegada.error;
  }

  if (errProd) {
    throw criarErroOperacionalSupabase(
      errProd,
      'Falha ao atualizar produto'
    );
  }
  if (!produto) {
    throw new Error(
      'Não foi possível atualizar o produto (verifique suas permissões de Gestão).'
    );
  }

  const { data: estoque, error: errEst } = await client
    .from('estoque_vitrine')
    .upsert(
      {
        produto_id: params.produtoId,
        saldo_atual: saldoAtual,
        estoque_minimo: minimo,
        estoque_ideal: ideal,
        atualizado_em: agoraIso,
      },
      { onConflict: 'produto_id' }
    )
    .select('*')
    .maybeSingle();

  if (errEst) {
    throw criarErroOperacionalSupabase(
      errEst,
      'Falha ao atualizar parâmetros de estoque'
    );
  }
  if (!estoque) {
    throw new Error(
      'Falha ao atualizar parâmetros de estoque: registro não encontrado.'
    );
  }

  const alertaAberto = await sincronizarAlertaPorSaldoNoBanco({
    client,
    produtoId: params.produtoId,
    usuarioId: params.usuarioId,
    saldoAtual,
    estoqueMinimo: minimo,
    agoraIso,
  });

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
    throw criarErroOperacionalSupabase(
      errResAlertas,
      'Falha ao encerrar alertas do produto'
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
    throw criarErroOperacionalSupabase(
      errSoft,
      'Falha ao remover produto da vitrine'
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
