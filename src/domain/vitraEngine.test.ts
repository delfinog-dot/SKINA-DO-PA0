import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  bloquearTeclasNaoInteiras,
  limitarTresDigitosInteiros,
} from '../utils/a11yHooks.ts';
import {
  CATALOGO_SETORES_VITRINE,
  LIMITE_MAXIMO_QUANTIDADE_VITRINE,
  MAX_DIGITOS_QUANTIDADE_VITRINE,
  MENSAGEM_CAPACIDADE_BANDEJA_INVALIDA,
  MENSAGEM_LIMITE_MAXIMO_CONTAGEM,
  MENSAGEM_LIMITE_MAXIMO_REPOSICAO,
  MENSAGEM_MINIMO_MENOR_QUE_META,
  ROTULO_PEDIDO_MANUAL_BALCAO,
  ROTULO_SETOR_VITRINE,
  agruparConferenciasPorLote,
  agruparHistoricoConferenciasPorDia,
  agruparProdutosPorSetor,
  alternarSelecaoSetorConferencia,
  aplicarContagemDigitadaEmLista,
  aplicarContagemLoteEmProdutos,
  aplicarMarcadorAjusteAvulsoEmTimestamp,
  aplicarMarcadorTurnoEmTimestamp,
  aplicarReposicaoEmLista,
  avaliarDisparoLembreteContagem,
  buscarProdutosPreditivo,
  calcularAjusteAutomaticoConferencia,
  calcularNivelAlertaReposicao,
  calcularQuantidadeSugeridaReposicao,
  calcularResumoBalancoTerceirizados,
  calcularResumoPicosFabricacao,
  classificarStatusVitrine,
  classificarTipoReposicao,
  classificarTurnoConferencia,
  codificarCodigoReferenciaSetorLegado,
  consolidarHistoricoPorDiaETurnos,
  contarConferenciasPorPeriodo,
  criarErroOperacionalSupabase,
  decodificarCodigoPdvParaExibicao,
  descreverConfirmacaoSolicitacaoReposicao,
  descreverSugestaoAlertaReposicao,
  deveSincronizarSaldoAoVivoNaContagem,
  diagnosticarErroSupabase,
  ehTimestampAjusteAvulsoVitrine,
  escolherFiltroPeriodoParaData,
  executarEmLotesConcorrentes,
  extrairCodigoLimpoDeLeitura,
  extrairComandoDeepLinkDeMensagemSw,
  extrairComandoDeepLinkDeSearchParams,
  extrairQuantidadeReposicaoInput,
  extrairTurnoDeTimestampConferencia,
  filtrarApenasConferenciasFormaisDeTurno,
  filtrarConferenciasPorPeriodo,
  filtrarProdutosPorSetores,
  formatarEquivalenciaBandejaPaes,
  formatarMovimentacaoResumoDia,
  formatarPesoKgBr,
  formatarRotuloDiaConsolidadoBr,
  gerarTextoListaWhatsApp,
  identificarSugestoesReposicaoPosBalanco,
  inicializarFormularioModalProduto,
  limitarTamanhoFonteGestao,
  localizarProdutoPorCodigoOuQr,
  mapearCategoriaDbParaUi,
  mapearCategoriaUiParaDb,
  montarPayloadNotificacaoRicaAlerta,
  montarTextoNotificacaoAlerta,
  montarVisaoVitrine,
  normalizarConfiguracaoBandejaProduto,
  normalizarPesoReferenciaPaes,
  normalizarTurnoConferencia,
  obterAlertasReposicao,
  obterEstadoAcessibilidadeVisual,
  obterEstadoBotaoSolicitarReposicao,
  obterIndicadorPicoFabricacaoProduto,
  obterIndicadorValidadeTempoProduto,
  obterOrigemPadraoPorSetor,
  obterSaldoAnteriorHistoricoProduto,
  obterSetoresGiroDiario,
  obterSetoresTerceirizados,
  obterTurnoPadraoPorHorario,
  obterUnidadesPermitidasProduto,
  ORDEM_TURNOS_CONFERENCIA,
  permiteBandejaProducaoPaes,
  permiteConversaoKgPaes,
  podeGerenciarCatalogoVitrine,
  reconciliarItemInventario,
  removerProdutoDeLista,
  resolverInputReposicaoCard,
  resumirAjustesAutomaticosLote,
  sincronizarDataReferenciaNaViradaDoDia,
  TAMANHO_FONTE_BALCAO_PADRAO,
  TAMANHO_FONTE_GESTAO_MAXIMO,
  TAMANHO_FONTE_GESTAO_MINIMO,
  TAMANHO_FONTE_GESTAO_PADRAO,
  sugerirEstoqueMinimoProduto,
  validarEntradasParametrosEstoqueModal,
  validarParametrosEstoqueProduto,
  validarQuantidadeContagemVitrine,
  validarQuantidadeReposicaoVitrine,
  vincularTurnosConhecidosConferencias,
} from './vitraEngine.ts';
import { criarEstadoInicial } from '../data/seedData.ts';
import {
  dataEhFutura,
  dataEhRetroativa,
  comporTimestampDataContagemLocal,
  diaLocalDeIso,
  formatarDataContagemConfirmacaoBr,
  formatarDataHoraBr,
  formatarRotuloGrupoDataBr,
} from '../utils/dataLocal.ts';

test('Classificação de status da vitrine distingue critico, atencao e abastecido corretamente', () => {
  // Mínimo 10, Ideal 30 -> faixaAtencao = 10 + ceil(20 * 0.35) = 17
  assert.equal(classificarStatusVitrine(0, 10, 30), 'critico');
  assert.equal(classificarStatusVitrine(10, 10, 30), 'critico');
  assert.equal(classificarStatusVitrine(11, 10, 30), 'atencao');
  assert.equal(classificarStatusVitrine(17, 10, 30), 'atencao');
  assert.equal(classificarStatusVitrine(18, 10, 30), 'abastecido');
  assert.equal(classificarStatusVitrine(30, 10, 30), 'abastecido');
});

test('Nível de alerta no banco diferencia item zerado (critico), no mínimo (atencao) e acima do mínimo (null)', () => {
  assert.equal(calcularNivelAlertaReposicao(0, 8), 'critico');
  assert.equal(calcularNivelAlertaReposicao(1, 8), 'atencao');
  assert.equal(calcularNivelAlertaReposicao(8, 8), 'atencao');
  assert.equal(calcularNivelAlertaReposicao(9, 8), null);
});

test('Catálogo base da vitrine mantém todos os salgados como terceirizados e bebidas como revenda', () => {
  const estado = criarEstadoInicial();
  assert.equal(estado.produtos.length, 6);

  const salgados = estado.produtos.filter((p) => p.categoria === 'salgados');
  assert.equal(salgados.length, 2);
  for (const salgado of salgados) {
    assert.equal(salgado.origem, 'terceirizado');
  }

  const bebidas = estado.produtos.filter((p) => p.categoria === 'bebidas');
  assert.equal(bebidas.length, 2);
  for (const bebida of bebidas) {
    assert.equal(bebida.origem, 'revenda');
  }
});

test('Contagem digitada repetida em nível baixo ou zero nunca duplica alerta para o mesmo produto', () => {
  const estado = criarEstadoInicial();
  let produtos = estado.produtos;

  // Digita 3 un para Bolo de Cenoura (mínimo = 3) -> abre 1 alerta
  produtos = aplicarContagemDigitadaEmLista(produtos, 'bolo-cenoura', 3);
  assert.equal(
    obterAlertasReposicao(produtos).filter((a) => a.id === 'bolo-cenoura')
      .length,
    1
  );

  // Digita 0 un em seguida para o mesmo produto -> atualiza, mas continua apenas 1 alerta
  produtos = aplicarContagemDigitadaEmLista(produtos, 'bolo-cenoura', 0);
  const alertasAposZero = obterAlertasReposicao([
    ...produtos,
    produtos.find((p) => p.id === 'bolo-cenoura')!,
  ]);
  const alertasBolo = alertasAposZero.filter((a) => a.id === 'bolo-cenoura');
  assert.equal(
    alertasBolo.length,
    1,
    'Mesmo produto não pode gerar alertas duplicados'
  );
  assert.equal(alertasBolo[0]?.quantidadeAtual, 0);
  assert.equal(alertasBolo[0]?.status, 'critico');
});

test('Repor produto acima do estoque mínimo encerra o alerta; reposição parcial mantém alerta ativo', () => {
  const estado = criarEstadoInicial();
  // Pão Francês inicia com 18 un (mínimo = 35, ideal = 125) -> em alerta
  let produtos = aplicarContagemDigitadaEmLista(estado.produtos, 'pao-frances', 10);
  assert.equal(
    obterAlertasReposicao(produtos).some((a) => a.id === 'pao-frances'),
    true
  );

  // Reposição parcial (+20 => saldo 30 <= mínimo 35) -> mantém alerta aberto
  produtos = aplicarReposicaoEmLista(produtos, 'pao-frances', 20);
  assert.equal(
    obterAlertasReposicao(produtos).some((a) => a.id === 'pao-frances'),
    true
  );

  // Reposição até a meta sugerida -> saldo ultrapassa o mínimo e encerra o alerta
  const paoAtual = produtos.find((p) => p.id === 'pao-frances')!;
  const qtdSugerida = calcularQuantidadeSugeridaReposicao(paoAtual);
  produtos = aplicarReposicaoEmLista(produtos, 'pao-frances', qtdSugerida);

  assert.equal(
    obterAlertasReposicao(produtos).some((a) => a.id === 'pao-frances'),
    false,
    'Produto reposto acima do mínimo deve sair imediatamente da lista de alertas'
  );

  const visaoPao = montarVisaoVitrine(produtos).find(
    (p) => p.id === 'pao-frances'
  )!;
  assert.equal(visaoPao.status, 'abastecido');
});

test('Reconciliação de contagem digitada calcula diferença exata sem alterar outros itens e bloqueia código 99', () => {
  const estado = criarEstadoInicial();
  const coxinha = estado.produtos.find((p) => p.id === 'coxinha-frango')!;
  const rec = reconciliarItemInventario(coxinha, 19);

  assert.equal(rec.contagemFisica, 19);
  assert.equal(rec.divergenciaUnidades, 19 - coxinha.quantidadeAtual);

  const busca99 = buscarProdutosPreditivo(estado.produtos, '99');
  assert.equal(busca99.alertaCodigo99, true);
});

test('Alerta aberto de sinalização manual mantém banner e status sincronizados e encerra após reposição acima do mínimo', () => {
  const estado = criarEstadoInicial();
  // Coloca Pão Francês abastecido (100 un > mínimo 35, ideal 120) e simula alerta 'aberto' no banco
  let produtos = estado.produtos.map((p) =>
    p.id === 'pao-frances'
      ? {
          ...p,
          quantidadeAtual: 100,
          solicitacaoReposicaoAberta: true,
          nivelAlertaAberto: 'atencao' as const,
        }
      : p
  );

  const visaoEmAlerta = montarVisaoVitrine(produtos).find(
    (p) => p.id === 'pao-frances'
  )!;
  assert.equal(
    visaoEmAlerta.status,
    'atencao',
    'Produto sinalizado não deve aparecer como abastecido enquanto houver alerta aberto'
  );
  assert.equal(
    obterAlertasReposicao(produtos).some((a) => a.id === 'pao-frances'),
    true
  );

  // Confirma reposição (+20 => 120 > mínimo 35) -> encerra alerta e volta para abastecido
  produtos = aplicarReposicaoEmLista(
    produtos,
    'pao-frances',
    20,
    new Date().toISOString(),
    120
  );
  const visaoAposRepor = montarVisaoVitrine(produtos).find(
    (p) => p.id === 'pao-frances'
  )!;
  assert.equal(visaoAposRepor.solicitacaoReposicaoAberta, false);
  assert.equal(visaoAposRepor.status, 'abastecido');
  assert.equal(
    obterAlertasReposicao(produtos).some((a) => a.id === 'pao-frances'),
    false
  );
});

test('Agrupamento de conferências unifica lotes do mesmo usuário em até 5s e separa usuários/horários distintos', () => {
  const grupos = agruparConferenciasPorLote([
    {
      id: 'c3',
      usuarioId: 'u-gestao',
      responsavelNome: 'Empresária (Gestão)',
      produtoId: 'p-manual',
      produtoNome: 'Pão manual',
      unidade: 'un',
      quantidadeDigitada: 12,
      criadoEm: '2026-11-30T19:15:03.200Z',
    },
    {
      id: 'c2',
      usuarioId: 'u-gestao',
      responsavelNome: 'Empresária (Gestão)',
      produtoId: 'p-frances',
      produtoNome: 'Pão francês',
      unidade: 'bdj',
      quantidadeDigitada: 23,
      criadoEm: '2026-11-30T19:15:01.000Z',
    },
    {
      id: 'c1',
      usuarioId: 'u-balcao',
      responsavelNome: 'Equipe Balcão',
      produtoId: 'p-coxinha',
      produtoNome: 'Coxinha de Frango',
      unidade: 'un',
      quantidadeDigitada: 18,
      criadoEm: '2026-11-30T19:15:00.500Z',
    },
  ]);

  assert.equal(grupos.length, 2);
  assert.equal(grupos[0]?.responsavelNome, 'Empresária (Gestão)');
  assert.equal(grupos[0]?.totalItens, 2);
  assert.equal(grupos[0]?.resumoItens, 'Pão francês: 23 · Pão manual: 12');

  assert.equal(grupos[1]?.responsavelNome, 'Equipe Balcão');
  assert.equal(grupos[1]?.totalItens, 1);
  assert.equal(grupos[1]?.resumoItens, 'Coxinha de Frango: 18');

  const dataLocalTeste = new Date(2026, 10, 30, 16, 8, 0);
  assert.equal(formatarDataHoraBr(dataLocalTeste), '30/11/2026 às 16:08');
});

test('Classificação de fluxo unifica todos os itens em Pedir para Repor e gera lista WhatsApp sem dados financeiros', () => {
  assert.equal(
    classificarTipoReposicao({
      origem: 'producao_propria',
      categoria: 'forno',
      quantidadeAtual: 0,
      nivelAlertaAberto: 'critico',
    }),
    'pedir_compra'
  );

  assert.equal(
    classificarTipoReposicao({
      origem: 'terceirizado',
      categoria: 'salgados',
      quantidadeAtual: 4,
      nivelAlertaAberto: 'atencao',
    }),
    'pedir_compra'
  );

  assert.equal(
    classificarTipoReposicao({
      origem: 'revenda',
      categoria: 'bebidas',
      quantidadeAtual: 6,
      nivelAlertaAberto: 'atencao',
    }),
    'pedir_compra'
  );

  assert.equal(
    classificarTipoReposicao({
      origem: 'revenda',
      categoria: 'bebidas',
      quantidadeAtual: 0,
      nivelAlertaAberto: 'critico',
    }),
    'pedir_compra'
  );

  assert.equal(
    classificarTipoReposicao({
      origem: 'revenda',
      categoria: 'bebidas',
      quantidadeAtual: 5,
      nivelAlertaAberto: 'critico',
    }),
    'pedir_compra'
  );

  const texto = gerarTextoListaWhatsApp(
    [
      {
        nome: 'Coxinha de Frango',
        quantidadeAtual: 4,
        estoqueIdeal: 25,
        unidade: 'un',
      },
      {
        nome: 'Coca-Cola Lata',
        quantidadeAtual: 0,
        estoqueIdeal: 18,
        unidade: 'un',
      },
    ],
    new Date(2026, 10, 30, 16, 20, 0)
  );

  assert.equal(
    texto,
    [
      'Vitra | Skina do Pão — Lista de Reposição',
      'Data: 30/11/2026 às 16:20',
      '',
      'Coxinha de Frango: pedir 21 un (atual: 4 un | meta: 25 un)',
      '',
      'Coca-Cola Lata: pedir 18 un (atual: 0 un | meta: 18 un)',
    ].join('\n')
  );
  assert.equal(texto.includes('R$'), false);
  assert.equal(/\$\s*\d/.test(texto), false);
});

test('montarTextoNotificacaoAlerta gera títulos e corpos unificados em Pedir para Repor sem dados financeiros', () => {
  // 1) Produção própria em nível de atenção -> Pedir para Repor
  const pedirAtencao = montarTextoNotificacaoAlerta(
    {
      id: 'pao-frances',
      nome: 'Pão Francês',
      categoria: 'forno',
      origem: 'producao_propria',
      unidade: 'un',
      quantidadeAtual: 12,
      estoqueMinimo: 35,
      estoqueIdeal: 120,
    },
    'atencao'
  );
  assert.equal(pedirAtencao.titulo, 'Pedir para Repor · Pão Francês');
  assert.equal(
    pedirAtencao.corpo,
    'Restam 12 un (mín: 35 un | meta: 120 un) · Pedir +108 un · Panificação / Cesto'
  );

  // 2) Produção própria zerada / nível crítico -> Urgente · Pedir para Repor
  const pedirUrgenteZerado = montarTextoNotificacaoAlerta(
    {
      id: 'bolo-cenoura',
      nome: 'Bolo de Cenoura',
      categoria: 'confeitaria',
      origem: 'producao_propria',
      unidade: 'un',
      saldo: 0,
      estoqueMinimo: 3,
      estoqueIdeal: 10,
    },
    'critico'
  );
  assert.equal(
    pedirUrgenteZerado.titulo,
    'Urgente · Pedir para Repor · Bolo de Cenoura'
  );
  assert.equal(
    pedirUrgenteZerado.corpo,
    'Restam 0 un (mín: 3 un | meta: 10 un) · Pedir +10 un · Confeitaria / Vitrine Fria'
  );

  // 2b) Produção própria com saldo > 0 mas nível crítico explícito -> Urgente · Pedir para Repor
  const pedirUrgenteCritico = montarTextoNotificacaoAlerta(
    {
      id: 'pao-queijo',
      nome: 'Pão de Queijo',
      categoria: 'forno',
      origem: 'producao_propria',
      unidade: 'un',
      quantidadeAtual: 4,
      estoqueMinimo: 10,
      estoqueIdeal: 30,
    },
    'critico'
  );
  assert.equal(
    pedirUrgenteCritico.titulo,
    'Urgente · Pedir para Repor · Pão de Queijo'
  );
  assert.equal(
    pedirUrgenteCritico.corpo,
    'Restam 4 un (mín: 10 un | meta: 30 un) · Pedir +26 un · Panificação / Cesto'
  );

  // 3) Revenda em nível atenção -> Pedir para Repor (unificado)
  const revendaAtencao = montarTextoNotificacaoAlerta(
    {
      id: 'coca-lata',
      nome: 'Coca-Cola Lata',
      categoria: 'bebidas',
      origem: 'revenda',
      unidade: 'un',
      quantidadeAtual: 5,
      estoqueMinimo: 6,
      estoqueIdeal: 18,
    },
    'atencao'
  );
  assert.equal(revendaAtencao.titulo, 'Pedir para Repor · Coca-Cola Lata');
  assert.equal(
    revendaAtencao.corpo,
    'Restam 5 un (mín: 6 un | meta: 18 un) · Pedir +13 un · Geladeira / Bebidas'
  );

  // 4) Revenda em nível crítico -> Urgente · Pedir para Repor
  const revendaCritica = montarTextoNotificacaoAlerta(
    {
      id: 'coca-lata',
      nome: 'Coca-Cola Lata',
      categoria: 'bebidas',
      origem: 'revenda',
      unidade: 'un',
      quantidadeAtual: 4,
      estoqueMinimo: 6,
      estoqueIdeal: 18,
    },
    'critico'
  );
  assert.equal(
    revendaCritica.titulo,
    'Urgente · Pedir para Repor · Coca-Cola Lata'
  );
  assert.equal(
    revendaCritica.corpo,
    'Restam 4 un (mín: 6 un | meta: 18 un) · Pedir +14 un · Geladeira / Bebidas'
  );

  // 5) Terceirizado -> Pedir para Repor
  const terceirizado = montarTextoNotificacaoAlerta(
    {
      id: 'coxinha-frango',
      nome: 'Coxinha de Frango',
      categoria: 'salgados',
      origem: 'terceirizado',
      unidade: 'un',
      quantidadeAtual: 3,
      estoqueMinimo: 8,
      estoqueIdeal: 25,
    },
    'atencao'
  );
  assert.equal(
    terceirizado.titulo,
    'Pedir para Repor · Coxinha de Frango'
  );
  assert.equal(
    terceirizado.corpo,
    'Restam 3 un (mín: 8 un | meta: 25 un) · Pedir +22 un · Estufa Quente'
  );

  for (const notif of [
    pedirAtencao,
    pedirUrgenteZerado,
    pedirUrgenteCritico,
    revendaAtencao,
    revendaCritica,
    terceirizado,
  ]) {
    const combinado = `${notif.titulo} ${notif.corpo}`;
    assert.equal(combinado.includes('R$'), false);
    assert.equal(/\$\s*\d/.test(combinado), false);
    assert.equal(combinado.includes('Retirar'), false);
  }
});

test('agruparHistoricoConferenciasPorDia formata cabeçalhos com vírgula sem travessão, horário, perfil e Delta por produto', () => {
  const referenciaHoje = new Date(2026, 11, 1, 14, 0, 0); // 01/12/2026 local

  const lotes = [
    {
      id: 'lote-hoje-2',
      usuarioId: 'u-gestao',
      criadoEm: new Date(2026, 11, 1, 13, 3, 0).toISOString(),
      responsavelNome: 'Empresária (Gestão)',
      responsavelPapel: 'gestao' as const,
      totalItens: 2,
      resumoItens: 'Coca-Cola Lata 395ml: 7 · Coxinha de frango: 15',
      itens: [
        {
          produtoId: 'coca',
          produtoNome: 'Coca-Cola Lata 395ml',
          unidade: 'un',
          quantidadeDigitada: 7,
        },
        {
          produtoId: 'coxinha',
          produtoNome: 'Coxinha de frango',
          unidade: 'un',
          quantidadeDigitada: 15,
        },
      ],
    },
    {
      id: 'lote-hoje-1',
      usuarioId: 'u-balcao',
      criadoEm: new Date(2026, 11, 1, 9, 45, 0).toISOString(),
      responsavelNome: 'Equipe Balcão',
      responsavelPapel: 'balcao' as const,
      totalItens: 2,
      resumoItens: 'Coca-Cola Lata 395ml: 7 · Coxinha de frango: 0',
      itens: [
        {
          produtoId: 'coca',
          produtoNome: 'Coca-Cola Lata 395ml',
          unidade: 'un',
          quantidadeDigitada: 7,
        },
        {
          produtoId: 'coxinha',
          produtoNome: 'Coxinha de frango',
          unidade: 'un',
          quantidadeDigitada: 0,
        },
      ],
    },
    {
      id: 'lote-ontem',
      usuarioId: 'u-balcao',
      criadoEm: new Date(2026, 10, 30, 18, 20, 0).toISOString(),
      responsavelNome: 'Equipe Balcão',
      responsavelPapel: 'balcao' as const,
      totalItens: 1,
      resumoItens: 'Coxinha de frango: 17',
      itens: [
        {
          produtoId: 'coxinha',
          produtoNome: 'Coxinha de frango',
          unidade: 'un',
          quantidadeDigitada: 17,
        },
      ],
    },
    {
      id: 'lote-antigo',
      usuarioId: 'u-gestao',
      criadoEm: new Date(2026, 10, 28, 8, 10, 0).toISOString(),
      responsavelNome: 'Empresária',
      responsavelPapel: 'gestao' as const,
      totalItens: 1,
      resumoItens: 'Pão francês: 19',
      itens: [
        {
          produtoId: 'pao',
          produtoNome: 'Pão francês',
          unidade: 'bdj',
          quantidadeDigitada: 19,
        },
      ],
    },
  ];

  const grupos = agruparHistoricoConferenciasPorDia(lotes, referenciaHoje);

  assert.equal(grupos.length, 3);
  assert.equal(grupos[0]?.rotuloData, 'Hoje, 01/12/2026');
  assert.equal(grupos[1]?.rotuloData, 'Ontem, 30/11/2026');
  assert.equal(grupos[2]?.rotuloData, '28/11/2026');

  for (const g of grupos) {
    assert.equal(g.rotuloData.includes('—'), false);
  }

  // Verifica horários, perfis e variações (Deltas)
  const regMaisRecente = grupos[0]?.registros[0]!;
  assert.equal(regMaisRecente.horario, '13:03');
  assert.equal(regMaisRecente.responsavelRotulo, 'Empresária');
  assert.equal(regMaisRecente.tomPerfil, 'gestao');
  // Coca manteve 7 -> variacao 0; Coxinha subiu de 0 para 15 -> variacao +15
  assert.equal(regMaisRecente.itens[0]?.variacao, 0);
  assert.equal(regMaisRecente.itens[1]?.variacao, 15);

  const regManhaHoje = grupos[0]?.registros[1]!;
  assert.equal(regManhaHoje.horario, '09:45');
  assert.equal(regManhaHoje.responsavelRotulo, 'Equipe Balcão');
  assert.equal(regManhaHoje.tomPerfil, 'balcao');
  // Coca apareceu pela 1ª vez -> null; Coxinha caiu de 17 (ontem) para 0 -> -17
  assert.equal(regManhaHoje.itens[0]?.variacao, null);
  assert.equal(regManhaHoje.itens[1]?.variacao, -17);

  const regOntem = grupos[1]?.registros[0]!;
  assert.equal(regOntem.horario, '18:20');
  // Coxinha apareceu pela 1ª vez no histórico -> null
  assert.equal(regOntem.itens[0]?.variacao, null);
});

test('Alerta manual com saldo igual ou acima da meta não força +1 artificial e exibe Pedido manual do balcão', () => {
  // 1) Item de produção própria com saldo acima da meta sinalizado manualmente
  const sugestaoRetiradaManual = descreverSugestaoAlertaReposicao({
    quantidadeAtual: 19,
    estoqueMinimo: 5,
    estoqueIdeal: 15,
    unidade: 'bdj',
    loteReposicaoPadrao: 5,
    origem: 'producao_propria',
    categoria: 'forno',
    nivelAlertaAberto: 'atencao',
    tipoAcaoReposicao: 'pedir_compra',
  });
  assert.equal(sugestaoRetiradaManual.pedidoManualSemFaltante, true);
  assert.equal(sugestaoRetiradaManual.quantidadeFaltante, null);
  assert.equal(sugestaoRetiradaManual.rotuloAcao, ROTULO_PEDIDO_MANUAL_BALCAO);
  assert.equal(sugestaoRetiradaManual.rotuloAcao.includes('+1'), false);

  // 2) Item de revenda/terceirizado com saldo igual à meta sinalizado
  const sugestaoCompraManual = descreverSugestaoAlertaReposicao({
    quantidadeAtual: 18,
    estoqueMinimo: 6,
    estoqueIdeal: 18,
    unidade: 'un',
    loteReposicaoPadrao: 12,
    origem: 'revenda',
    categoria: 'bebidas',
    nivelAlertaAberto: 'critico',
    tipoAcaoReposicao: 'pedir_compra',
  });
  assert.equal(sugestaoCompraManual.pedidoManualSemFaltante, true);
  assert.equal(sugestaoCompraManual.quantidadeFaltante, null);
  assert.equal(sugestaoCompraManual.rotuloAcao, 'Pedido manual do balcão');
  assert.equal(sugestaoCompraManual.quantidadeParaConfirmar, 12);

  // 3) Notificação também omite +1 artificial quando saldo >= meta
  const notifManual = montarTextoNotificacaoAlerta(
    {
      id: 'pao-frances',
      nome: 'Pão Francês',
      categoria: 'forno',
      origem: 'producao_propria',
      unidade: 'bdj',
      quantidadeAtual: 19,
      estoqueMinimo: 5,
      estoqueIdeal: 15,
    },
    'atencao'
  );
  assert.equal(
    notifManual.corpo,
    'Restam 19 bdj (mín: 5 bdj | meta: 15 bdj) · Pedido manual do balcão · Panificação / Cesto'
  );

  // 4) Quando há déficit real (saldo < meta), sugere Pedir: +diferença para qualquer origem
  const sugestaoComDeficit = descreverSugestaoAlertaReposicao({
    quantidadeAtual: 4,
    estoqueMinimo: 8,
    estoqueIdeal: 25,
    unidade: 'un',
    loteReposicaoPadrao: 15,
    origem: 'producao_propria',
    categoria: 'confeitaria',
    nivelAlertaAberto: 'atencao',
  });
  assert.equal(sugestaoComDeficit.pedidoManualSemFaltante, false);
  assert.equal(sugestaoComDeficit.quantidadeFaltante, 21);
  assert.equal(sugestaoComDeficit.rotuloAcao, 'Pedir: +21 un');
});

test('Pedido manual com saldo acima do mínimo é Atenção; saldo <= mínimo ou zerado é Crítico; KPIs refletem a distinção', () => {
  const estado = criarEstadoInicial();
  const base = estado.produtos.find((p) => p.id === 'coca-cola-lata')!;

  // (a) Saldo 16 un com Mín 4 un e alerta manual aberto (inclusive nível 'critico' de "sem reserva")
  const manualAcimaMinimo = {
    ...base,
    quantidadeAtual: 16,
    estoqueMinimo: 4,
    estoqueIdeal: 36,
    solicitacaoReposicaoAberta: true,
    nivelAlertaAberto: 'atencao' as const,
  };
  const semReservaAcimaMinimo = {
    ...manualAcimaMinimo,
    id: 'coca-sem-reserva',
    nivelAlertaAberto: 'critico' as const,
  };

  // (b) Saldo igual ao mínimo, abaixo do mínimo e zerado
  const noMinimo = { ...base, id: 'no-minimo', quantidadeAtual: 4, estoqueMinimo: 4, estoqueIdeal: 36 };
  const abaixoMinimo = { ...base, id: 'abaixo-minimo', quantidadeAtual: 2, estoqueMinimo: 4, estoqueIdeal: 36 };
  const zerado = { ...base, id: 'zerado', quantidadeAtual: 0, estoqueMinimo: 4, estoqueIdeal: 36 };
  const abastecido = {
    ...base,
    id: 'ok',
    quantidadeAtual: 30,
    estoqueMinimo: 4,
    estoqueIdeal: 36,
    solicitacaoReposicaoAberta: false,
    nivelAlertaAberto: null,
  };

  const visoes = montarVisaoVitrine([
    manualAcimaMinimo,
    semReservaAcimaMinimo,
    noMinimo,
    abaixoMinimo,
    zerado,
    abastecido,
  ]);
  const statusPorId = Object.fromEntries(visoes.map((v) => [v.id, v.status]));

  assert.equal(statusPorId['coca-cola-lata'], 'atencao');
  assert.equal(statusPorId['coca-sem-reserva'], 'atencao');
  assert.equal(statusPorId['no-minimo'], 'critico');
  assert.equal(statusPorId['abaixo-minimo'], 'critico');
  assert.equal(statusPorId['zerado'], 'critico');
  assert.equal(statusPorId['ok'], 'abastecido');

  // Contadores dos KPIs: 3 críticos, 2 atenção, 1 OK
  const contar = (s: string) => visoes.filter((v) => v.status === s).length;
  assert.equal(contar('critico'), 3);
  assert.equal(contar('atencao'), 2);
  assert.equal(contar('abastecido'), 1);

  // Pedido manual acima do mínimo continua na fila de alertas (sem ser crítico)
  const ids = obterAlertasReposicao([manualAcimaMinimo]).map((a) => a.id);
  assert.deepEqual(ids, ['coca-cola-lata']);
});

test('validarParametrosEstoqueProduto exige estoque_minimo >= 0 e estoque_minimo < estoque_ideal', () => {
  assert.equal(validarParametrosEstoqueProduto(4, 15).valido, true);
  assert.equal(validarParametrosEstoqueProduto(0, 1).valido, true);

  const igual = validarParametrosEstoqueProduto(10, 10);
  assert.equal(igual.valido, false);
  assert.equal(igual.erro, 'O estoque mínimo deve ser menor que a meta ideal');

  const maior = validarParametrosEstoqueProduto(20, 10);
  assert.equal(maior.valido, false);
  assert.equal(maior.erro, MENSAGEM_MINIMO_MENOR_QUE_META);

  const negativo = validarParametrosEstoqueProduto(-1, 10);
  assert.equal(negativo.valido, false);

  assert.equal(validarParametrosEstoqueProduto(Number.NaN, 10).valido, false);
});

test('podeGerenciarCatalogoVitrine restringe edição/remoção ao perfil gestao e removerProdutoDeLista limpa vitrine e alertas', () => {
  assert.equal(podeGerenciarCatalogoVitrine('gestao'), true);
  assert.equal(podeGerenciarCatalogoVitrine('balcao'), false);
  assert.equal(podeGerenciarCatalogoVitrine('producao'), false);
  assert.equal(podeGerenciarCatalogoVitrine(null), false);
  assert.equal(podeGerenciarCatalogoVitrine(undefined), false);

  const estado = criarEstadoInicial();
  // Coxinha de Frango está em alerta na carga inicial (saldo 4 <= mínimo 8)
  assert.equal(
    obterAlertasReposicao(estado.produtos).some(
      (a) => a.id === 'coxinha-frango'
    ),
    true
  );

  const aposRemocao = removerProdutoDeLista(estado.produtos, 'coxinha-frango');
  assert.equal(aposRemocao.length, estado.produtos.length - 1);
  assert.equal(
    montarVisaoVitrine(aposRemocao).some((v) => v.id === 'coxinha-frango'),
    false
  );
  assert.equal(
    obterAlertasReposicao(aposRemocao).some((a) => a.id === 'coxinha-frango'),
    false
  );
  // Demais itens permanecem intactos
  assert.equal(
    montarVisaoVitrine(aposRemocao).some((v) => v.id === 'pao-frances'),
    true
  );
});

test('Data da contagem escolhida (ex.: 30/11/2026) é preservada no timestamp, confirmação e agrupamento sem trocar pela data de hoje', () => {
  // Simula hoje = 02/12/2026 às 23:45 (horário noturno propenso a deslocamento UTC)
  const instanteHojeNoite = new Date(2026, 11, 2, 23, 45, 12);

  // 1) Usuário escolhe 30/11/2026 no input Data da contagem
  const isoRetroativo = comporTimestampDataContagemLocal(
    '2026-11-30',
    instanteHojeNoite
  );
  assert.equal(diaLocalDeIso(isoRetroativo), '2026-11-30');
  assert.equal(
    formatarDataContagemConfirmacaoBr(
      '2026-11-30',
      isoRetroativo,
      instanteHojeNoite
    ),
    '30/11/2026 às 23:45'
  );
  assert.equal(
    formatarRotuloGrupoDataBr('2026-11-30', instanteHojeNoite),
    '30/11/2026'
  );

  // 2) Usuário escolhe a própria data de hoje (02/12/2026)
  const isoHoje = comporTimestampDataContagemLocal(
    '2026-12-02',
    instanteHojeNoite
  );
  assert.equal(diaLocalDeIso(isoHoje), '2026-12-02');
  assert.equal(
    formatarDataContagemConfirmacaoBr('2026-12-02', isoHoje, instanteHojeNoite),
    'Hoje, 02/12/2026 às 23:45'
  );

  // 3) Lote salvo com 30/11/2026 agrupa em 30/11/2026 e não em Hoje, 02/12/2026
  const lotes = agruparConferenciasPorLote([
    {
      id: 'conf-30-nov-1',
      usuarioId: 'u-gestao',
      responsavelNome: 'Gestão Skina do Pão',
      responsavelPapel: 'gestao',
      produtoId: 'pao-frances',
      produtoNome: 'Pão Francês',
      unidade: 'un',
      quantidadeDigitada: 42,
      criadoEm: isoRetroativo,
      dataReferencia: '2026-11-30',
    },
    {
      id: 'conf-30-nov-2',
      usuarioId: 'u-gestao',
      responsavelNome: 'Gestão Skina do Pão',
      responsavelPapel: 'gestao',
      produtoId: 'coxinha-frango',
      produtoNome: 'Coxinha de Frango',
      unidade: 'un',
      quantidadeDigitada: 14,
      criadoEm: isoRetroativo,
      dataReferencia: '2026-11-30',
    },
  ]);

  assert.equal(lotes.length, 1);
  assert.equal(lotes[0]?.dataReferencia, '2026-11-30');

  const grupos = agruparHistoricoConferenciasPorDia(lotes, instanteHojeNoite);
  assert.equal(grupos.length, 1);
  assert.equal(grupos[0]?.dataIso, '2026-11-30');
  assert.equal(grupos[0]?.rotuloData, '30/11/2026');
  assert.equal(grupos[0]?.registros[0]?.horario, '23:45');
});

test('Filtros de período (Hoje, Últimos 7 dias, Último mês e Todas) filtram contagens, contam lotes e preservam Delta', () => {
  const referenciaHoje = new Date(2026, 11, 2, 14, 0, 0); // 02/12/2026

  const historico = [
    {
      id: 'c-hoje',
      usuarioId: 'u-balcao',
      criadoEm: comporTimestampDataContagemLocal(
        '2026-12-02',
        new Date(2026, 11, 2, 10, 30, 0)
      ),
      dataReferencia: '2026-12-02',
      responsavelNome: 'Atendimento Balcão',
      responsavelPapel: 'balcao' as const,
      totalItens: 1,
      resumoItens: 'Pão Francês: 25',
      itens: [
        {
          produtoId: 'pao-frances',
          produtoNome: 'Pão Francês',
          unidade: 'un',
          quantidadeDigitada: 25,
        },
      ],
    },
    {
      id: 'c-7dias-30nov',
      usuarioId: 'u-gestao',
      criadoEm: comporTimestampDataContagemLocal(
        '2026-11-30',
        new Date(2026, 10, 30, 18, 0, 0)
      ),
      dataReferencia: '2026-11-30',
      responsavelNome: 'Gestão Skina do Pão',
      responsavelPapel: 'gestao' as const,
      totalItens: 1,
      resumoItens: 'Pão Francês: 40',
      itens: [
        {
          produtoId: 'pao-frances',
          produtoNome: 'Pão Francês',
          unidade: 'un',
          quantidadeDigitada: 40,
        },
      ],
    },
    {
      id: 'c-7dias-limite',
      usuarioId: 'u-balcao',
      criadoEm: comporTimestampDataContagemLocal(
        '2026-11-26',
        new Date(2026, 10, 26, 8, 15, 0)
      ),
      dataReferencia: '2026-11-26',
      responsavelNome: 'Atendimento Balcão',
      responsavelPapel: 'balcao' as const,
      totalItens: 1,
      resumoItens: 'Pão Francês: 30',
      itens: [
        {
          produtoId: 'pao-frances',
          produtoNome: 'Pão Francês',
          unidade: 'un',
          quantidadeDigitada: 30,
        },
      ],
    },
    {
      id: 'c-mes-10nov',
      usuarioId: 'u-gestao',
      criadoEm: comporTimestampDataContagemLocal(
        '2026-11-10',
        new Date(2026, 10, 10, 9, 0, 0)
      ),
      dataReferencia: '2026-11-10',
      responsavelNome: 'Gestão Skina do Pão',
      responsavelPapel: 'gestao' as const,
      totalItens: 1,
      resumoItens: 'Pão Francês: 50',
      itens: [
        {
          produtoId: 'pao-frances',
          produtoNome: 'Pão Francês',
          unidade: 'un',
          quantidadeDigitada: 50,
        },
      ],
    },
    {
      id: 'c-antiga-outubro',
      usuarioId: 'u-gestao',
      criadoEm: comporTimestampDataContagemLocal(
        '2026-10-15',
        new Date(2026, 9, 15, 7, 30, 0)
      ),
      dataReferencia: '2026-10-15',
      responsavelNome: 'Gestão Skina do Pão',
      responsavelPapel: 'gestao' as const,
      totalItens: 1,
      resumoItens: 'Pão Francês: 60',
      itens: [
        {
          produtoId: 'pao-frances',
          produtoNome: 'Pão Francês',
          unidade: 'un',
          quantidadeDigitada: 60,
        },
      ],
    },
  ];

  const contadores = contarConferenciasPorPeriodo(historico, referenciaHoje);
  assert.deepEqual(contadores, {
    hoje: 1,
    '7dias': 3,
    mes: 4,
    todas: 5,
  });

  assert.deepEqual(
    filtrarConferenciasPorPeriodo(historico, 'hoje', referenciaHoje).map(
      (c) => c.id
    ),
    ['c-hoje']
  );
  assert.deepEqual(
    filtrarConferenciasPorPeriodo(historico, '7dias', referenciaHoje).map(
      (c) => c.id
    ),
    ['c-hoje', 'c-7dias-30nov', 'c-7dias-limite']
  );
  assert.deepEqual(
    filtrarConferenciasPorPeriodo(historico, 'mes', referenciaHoje).map(
      (c) => c.id
    ),
    ['c-hoje', 'c-7dias-30nov', 'c-7dias-limite', 'c-mes-10nov']
  );
  assert.deepEqual(
    filtrarConferenciasPorPeriodo(historico, 'todas', referenciaHoje).map(
      (c) => c.id
    ),
    [
      'c-hoje',
      'c-7dias-30nov',
      'c-7dias-limite',
      'c-mes-10nov',
      'c-antiga-outubro',
    ]
  );

  // Mesmo filtrando por "Hoje", o Delta compara com a contagem anterior (40 -> 25 = -15)
  const filtradasHoje = filtrarConferenciasPorPeriodo(
    historico,
    'hoje',
    referenciaHoje
  );
  const gruposHoje = agruparHistoricoConferenciasPorDia(
    filtradasHoje,
    referenciaHoje,
    historico
  );
  assert.equal(gruposHoje.length, 1);
  assert.equal(gruposHoje[0]?.rotuloData, 'Hoje, 02/12/2026');
  assert.equal(gruposHoje[0]?.registros[0]?.itens[0]?.variacao, -15);

  // Ajuste automático de período quando o usuário salva contagem retroativa estando em "Hoje"
  assert.equal(
    escolherFiltroPeriodoParaData('hoje', '2026-12-02', referenciaHoje),
    'hoje'
  );
  assert.equal(
    escolherFiltroPeriodoParaData('hoje', '2026-11-30', referenciaHoje),
    '7dias'
  );
  assert.equal(
    escolherFiltroPeriodoParaData('7dias', '2026-11-10', referenciaHoje),
    'mes'
  );
  assert.equal(
    escolherFiltroPeriodoParaData('mes', '2026-10-15', referenciaHoje),
    'todas'
  );
});

test('dataEhFutura bloqueia datas de contagem posteriores a hoje e aceita hoje e passado', () => {
  const ref = new Date(2026, 11, 2, 23, 30, 0);
  assert.equal(dataEhFutura('2026-12-03', ref), true);
  assert.equal(dataEhFutura('2027-01-01', ref), true);
  assert.equal(dataEhFutura('2026-12-02', ref), false);
  assert.equal(dataEhFutura('2026-11-30', ref), false);
  assert.equal(dataEhFutura('', ref), false);
});

test('consolidarHistoricoPorDiaETurnos unifica checkpoints da mesma data em 1 cartão por dia e calcula saldo final, Delta e Saída observada', () => {
  const referenciaHoje = new Date(2026, 11, 3, 20, 0, 0); // Qui., 03/12/2026

  assert.equal(
    formatarRotuloDiaConsolidadoBr('2026-12-03', referenciaHoje),
    'Hoje, 03/12/2026'
  );
  assert.equal(
    formatarRotuloDiaConsolidadoBr('2026-12-02', referenciaHoje),
    'Qua., 02/12/2026'
  );

  const historico = [
    // Hoje (03/12/2026): Fechamento às 19:10 -> Pão francês termina em 1 bdj, Coxinha zera em 0 un
    {
      id: 'c-03-fechamento',
      usuarioId: 'u-gestao',
      criadoEm: comporTimestampDataContagemLocal(
        '2026-12-03',
        new Date(2026, 11, 3, 19, 10, 0)
      ),
      dataReferencia: '2026-12-03',
      responsavelNome: 'Empresária (Gestão)',
      responsavelPapel: 'gestao' as const,
      totalItens: 2,
      resumoItens: 'Coxinha de Frango: 0 · Pão francês: 1',
      itens: [
        {
          produtoId: 'coxinha',
          produtoNome: 'Coxinha de Frango',
          unidade: 'un',
          quantidadeDigitada: 0,
        },
        {
          produtoId: 'pao',
          produtoNome: 'Pão francês',
          unidade: 'bdj',
          quantidadeDigitada: 1,
        },
      ],
    },
    // Hoje (03/12/2026): 3 contagens seguidas na Troca de Turno (14:30, 14:29, 14:27)
    {
      id: 'c-03-tarde-3',
      usuarioId: 'u-balcao',
      criadoEm: comporTimestampDataContagemLocal(
        '2026-12-03',
        new Date(2026, 11, 3, 14, 30, 0)
      ),
      dataReferencia: '2026-12-03',
      responsavelNome: 'Equipe Balcão',
      responsavelPapel: 'balcao' as const,
      totalItens: 2,
      resumoItens: 'Coxinha de Frango: 5 · Pão francês: 15',
      itens: [
        {
          produtoId: 'coxinha',
          produtoNome: 'Coxinha de Frango',
          unidade: 'un',
          quantidadeDigitada: 5,
        },
        {
          produtoId: 'pao',
          produtoNome: 'Pão francês',
          unidade: 'bdj',
          quantidadeDigitada: 15,
        },
      ],
    },
    {
      id: 'c-03-tarde-2',
      usuarioId: 'u-balcao',
      criadoEm: comporTimestampDataContagemLocal(
        '2026-12-03',
        new Date(2026, 11, 3, 14, 29, 0)
      ),
      dataReferencia: '2026-12-03',
      responsavelNome: 'Equipe Balcão',
      responsavelPapel: 'balcao' as const,
      totalItens: 1,
      resumoItens: 'Pão francês: 20',
      itens: [
        {
          produtoId: 'pao',
          produtoNome: 'Pão francês',
          unidade: 'bdj',
          quantidadeDigitada: 20,
        },
      ],
    },
    {
      id: 'c-03-tarde-1',
      usuarioId: 'u-balcao',
      criadoEm: comporTimestampDataContagemLocal(
        '2026-12-03',
        new Date(2026, 11, 3, 14, 27, 0)
      ),
      dataReferencia: '2026-12-03',
      responsavelNome: 'Equipe Balcão',
      responsavelPapel: 'balcao' as const,
      totalItens: 1,
      resumoItens: 'Pão francês: 25',
      itens: [
        {
          produtoId: 'pao',
          produtoNome: 'Pão francês',
          unidade: 'bdj',
          quantidadeDigitada: 25,
        },
      ],
    },
    // Hoje (03/12/2026): Abertura às 07:30 -> Pão subiu de 25 para 35 (+10 reposto), Coxinha 12 un
    {
      id: 'c-03-abertura',
      usuarioId: 'u-gestao',
      criadoEm: comporTimestampDataContagemLocal(
        '2026-12-03',
        new Date(2026, 11, 3, 7, 30, 0)
      ),
      dataReferencia: '2026-12-03',
      responsavelNome: 'Empresária (Gestão)',
      responsavelPapel: 'gestao' as const,
      totalItens: 2,
      resumoItens: 'Coxinha de Frango: 12 · Pão francês: 35',
      itens: [
        {
          produtoId: 'coxinha',
          produtoNome: 'Coxinha de Frango',
          unidade: 'un',
          quantidadeDigitada: 12,
        },
        {
          produtoId: 'pao',
          produtoNome: 'Pão francês',
          unidade: 'bdj',
          quantidadeDigitada: 35,
        },
      ],
    },
    // Dia anterior (Qua., 02/12/2026): Encerramento com Pão = 25 bdj e Coxinha = 15 un
    {
      id: 'c-02-fechamento',
      usuarioId: 'u-balcao',
      criadoEm: comporTimestampDataContagemLocal(
        '2026-12-02',
        new Date(2026, 11, 2, 19, 0, 0)
      ),
      dataReferencia: '2026-12-02',
      responsavelNome: 'Equipe Balcão',
      responsavelPapel: 'balcao' as const,
      totalItens: 2,
      resumoItens: 'Coxinha de Frango: 15 · Pão francês: 25',
      itens: [
        {
          produtoId: 'coxinha',
          produtoNome: 'Coxinha de Frango',
          unidade: 'un',
          quantidadeDigitada: 15,
        },
        {
          produtoId: 'pao',
          produtoNome: 'Pão francês',
          unidade: 'bdj',
          quantidadeDigitada: 25,
        },
      ],
    },
  ];

  const dias = consolidarHistoricoPorDiaETurnos(historico, referenciaHoje);

  // Consolida 5 contagens de 03/12 em 1 único cartão do dia + 1 cartão para 02/12
  assert.equal(dias.length, 2);

  const diaHoje = dias[0]!;
  assert.equal(diaHoje.dataIso, '2026-12-03');
  assert.equal(diaHoje.rotuloData, 'Hoje, 03/12/2026');
  assert.equal(diaHoje.totalCheckpoints, 5);
  assert.equal(diaHoje.ultimoHorario, '19:10');
  assert.deepEqual(
    diaHoje.responsaveis.map((r) => r.rotulo),
    ['Empresária', 'Equipe Balcão']
  );

  // Resumo Geral do Dia:
  // Coxinha: ontem 15 -> abertura 12 (-3) -> tarde 5 (-7) -> fechamento 0 (-5) => saldo 0, Delta -15, Saída 15, zerado=true
  const resumoCoxinha = diaHoje.resumoProdutos.find(
    (p) => p.produtoId === 'coxinha'
  )!;
  assert.equal(resumoCoxinha.saldoFinal, 0);
  assert.equal(resumoCoxinha.variacaoDia, -15);
  assert.equal(resumoCoxinha.saidaObservada, 15);
  assert.equal(resumoCoxinha.zerado, true);

  // Pão francês: ontem 25 -> abertura 35 (+10) -> 25 (-10) -> 20 (-5) -> 15 (-5) -> fechamento 1 (-14)
  // Saldo mais recente = 1 bdj | Delta líquido vs ontem (25) = -24 | Saída observada = 10 + 5 + 5 + 14 = 34 bdj
  const resumoPao = diaHoje.resumoProdutos.find((p) => p.produtoId === 'pao')!;
  assert.equal(resumoPao.saldoFinal, 1);
  assert.equal(resumoPao.variacaoDia, -24);
  assert.equal(resumoPao.saidaObservada, 34);
  assert.equal(resumoPao.zerado, false);

  // Dia anterior formatado como "Qua., 02/12/2026"
  const diaOntem = dias[1]!;
  assert.equal(diaOntem.rotuloData, 'Qua., 02/12/2026');
  assert.equal(diaOntem.totalCheckpoints, 1);
  assert.equal(diaOntem.resumoProdutos[0]?.variacaoDia, null);
  assert.equal(diaOntem.resumoProdutos[0]?.saidaObservada, 0);
});

test('Agrupamento por fluxo de turno (exclusivamente Manhã e Tarde) e precisão de Delta/Saída com filtro de período ativo', () => {
  const referenciaHoje = new Date(2026, 11, 3, 20, 0, 0); // 03/12/2026

  assert.equal(
    classificarTurnoConferencia({
      criadoEm: new Date(2026, 11, 3, 8, 15, 0).toISOString(),
    }),
    'manha'
  );
  assert.equal(
    classificarTurnoConferencia({
      criadoEm: new Date(2026, 11, 3, 14, 30, 0).toISOString(),
    }),
    'tarde'
  );
  assert.equal(
    classificarTurnoConferencia({
      criadoEm: new Date(2026, 11, 3, 19, 0, 0).toISOString(),
    }),
    'tarde'
  );
  // Respeita turno explícito mesmo fora da faixa horária padrão
  assert.equal(
    classificarTurnoConferencia({
      criadoEm: new Date(2026, 11, 3, 9, 0, 0).toISOString(),
      turno: 'tarde',
    }),
    'tarde'
  );

  const tsTarde = comporTimestampDataContagemLocal(
    '2026-12-03',
    new Date(2026, 11, 3, 15, 20, 0)
  );
  const tsManha = comporTimestampDataContagemLocal(
    '2026-12-03',
    new Date(2026, 11, 3, 7, 45, 0)
  );
  const tsOntem = comporTimestampDataContagemLocal(
    '2026-12-02',
    new Date(2026, 11, 2, 19, 30, 0)
  );

  const historicoBruto = [
    {
      id: 'h-hoje-tarde',
      usuarioId: 'u-balcao',
      criadoEm: tsTarde,
      dataReferencia: '2026-12-03',
      responsavelNome: 'Equipe Balcão',
      responsavelPapel: 'balcao' as const,
      totalItens: 1,
      resumoItens: 'Pão francês: 8',
      itens: [
        {
          produtoId: 'pao',
          produtoNome: 'Pão francês',
          unidade: 'bdj',
          quantidadeDigitada: 8,
        },
      ],
    },
    {
      id: 'h-hoje-manha',
      usuarioId: 'u-gestao',
      criadoEm: tsManha,
      dataReferencia: '2026-12-03',
      responsavelNome: 'Empresária',
      responsavelPapel: 'gestao' as const,
      totalItens: 1,
      resumoItens: 'Pão francês: 18',
      itens: [
        {
          produtoId: 'pao',
          produtoNome: 'Pão francês',
          unidade: 'bdj',
          quantidadeDigitada: 18,
        },
      ],
    },
    {
      id: 'h-ontem-noite',
      usuarioId: 'u-gestao',
      criadoEm: tsOntem,
      dataReferencia: '2026-12-02',
      responsavelNome: 'Empresária',
      responsavelPapel: 'gestao' as const,
      totalItens: 1,
      resumoItens: 'Pão francês: 22',
      itens: [
        {
          produtoId: 'pao',
          produtoNome: 'Pão francês',
          unidade: 'bdj',
          quantidadeDigitada: 22,
        },
      ],
    },
  ];

  const vinculados = vincularTurnosConhecidosConferencias(historicoBruto, [
    {
      dataReferencia: '2026-12-03',
      turno: 'tarde',
      registradoEm: tsTarde,
    },
  ]);

  const filtradasHoje = filtrarConferenciasPorPeriodo(
    vinculados,
    'hoje',
    referenciaHoje
  );
  const consolidadosHoje = consolidarHistoricoPorDiaETurnos(
    filtradasHoje,
    referenciaHoje,
    vinculados
  );

  assert.equal(consolidadosHoje.length, 1);
  const hoje = consolidadosHoje[0]!;
  const paoResumo = hoje.resumoProdutos[0]!;
  assert.equal(paoResumo.saldoFinal, 8);
  assert.equal(paoResumo.variacaoDia, -14);
  assert.equal(paoResumo.saidaObservada, 14);

  // Verifica apenas os 2 turnos permitidos: Manhã e Tarde (sem Troca de Turno)
  assert.deepEqual(ORDEM_TURNOS_CONFERENCIA, ['manha', 'tarde']);
  assert.deepEqual(
    hoje.turnos.map((t) => t.rotuloTurno),
    ['Manhã', 'Tarde']
  );

  const [manha, tarde] = hoje.turnos;
  assert.equal(manha?.possuiRegistros, true);
  assert.equal(manha?.ultimoHorario, '07:45');
  assert.equal(manha?.registros[0]?.horario, '07:45');
  assert.equal(manha?.registros[0]?.responsavelPapelRotulo, 'Empresária / Gestão');
  assert.equal(manha?.totalItensConferidos, 1);
  assert.equal(manha?.itens[0]?.quantidadeDigitada, 18);
  assert.equal(manha?.itens[0]?.variacao, -4);

  assert.equal(tarde?.possuiRegistros, true);
  assert.equal(tarde?.ultimoHorario, '15:20');
  assert.equal(tarde?.registros[0]?.horario, '15:20');
  assert.equal(tarde?.registros[0]?.responsavelPapelRotulo, 'Equipe Balcão');
  assert.equal(tarde?.totalItensConferidos, 1);
  assert.equal(tarde?.itens[0]?.quantidadeDigitada, 8);
  assert.equal(tarde?.itens[0]?.variacao, -10);
});

test('permiteBandejaProducaoPaes e normalizarConfiguracaoBandejaProduto restringem Bandeja (bdj) e Cap. bandeja exclusivamente à produção própria de pães', () => {
  // 1) Sincronização automática de origem pelo setor
  assert.equal(obterOrigemPadraoPorSetor('forno'), 'producao_propria');
  assert.equal(obterOrigemPadraoPorSetor('panificacao'), 'producao_propria');
  assert.equal(obterOrigemPadraoPorSetor('salgados'), 'terceirizado');
  assert.equal(
    obterOrigemPadraoPorSetor('salgados_terceirizados'),
    'terceirizado'
  );
  assert.equal(obterOrigemPadraoPorSetor('confeitaria'), 'producao_propria');
  assert.equal(obterOrigemPadraoPorSetor('bebidas'), 'revenda');
  assert.equal(obterOrigemPadraoPorSetor('frios'), 'revenda');
  assert.equal(obterOrigemPadraoPorSetor('subprodutos'), 'producao_propria');

  // 2) Regra explícita permiteBandejaProducaoPaes: true APENAS p/ forno/panificacao + producao_propria
  assert.equal(permiteBandejaProducaoPaes('forno', 'producao_propria'), true);
  assert.equal(
    permiteBandejaProducaoPaes('panificacao', 'producao_propria'),
    true
  );
  assert.equal(permiteBandejaProducaoPaes('forno', 'terceirizado'), false);
  assert.equal(permiteBandejaProducaoPaes('forno', 'revenda'), false);
  assert.equal(permiteBandejaProducaoPaes('salgados', 'terceirizado'), false);
  assert.equal(
    permiteBandejaProducaoPaes('salgados', 'producao_propria'),
    false
  );
  assert.equal(
    permiteBandejaProducaoPaes('confeitaria', 'producao_propria'),
    false
  );
  assert.equal(
    permiteBandejaProducaoPaes('bolos_confeitaria', 'producao_propria'),
    false
  );
  assert.equal(permiteBandejaProducaoPaes('bebidas', 'revenda'), false);
  assert.equal(permiteBandejaProducaoPaes('frios', 'revenda'), false);
  assert.equal(
    permiteBandejaProducaoPaes('subprodutos', 'producao_propria'),
    false
  );
  assert.equal(permiteBandejaProducaoPaes('outros', 'producao_propria'), false);
  assert.equal(permiteBandejaProducaoPaes(null, null), false);

  // 3) Unidades permitidas no seletor (kg e bdj exclusivos nos Pães; apenas un nos demais setores)
  assert.deepEqual(
    obterUnidadesPermitidasProduto('forno', 'producao_propria'),
    ['un', 'bdj', 'kg']
  );
  assert.deepEqual(
    obterUnidadesPermitidasProduto('salgados', 'terceirizado'),
    ['un']
  );
  assert.deepEqual(
    obterUnidadesPermitidasProduto('tapioca_lanches', 'producao_propria'),
    ['un']
  );
  assert.deepEqual(
    obterUnidadesPermitidasProduto('confeitaria', 'producao_propria'),
    ['un']
  );
  assert.deepEqual(obterUnidadesPermitidasProduto('frios', 'revenda'), ['un']);
  assert.deepEqual(obterUnidadesPermitidasProduto('bebidas', 'revenda'), [
    'un',
  ]);
  assert.deepEqual(
    obterUnidadesPermitidasProduto('subprodutos', 'producao_propria'),
    ['un']
  );

  // 4) Produção de pães aceita Bandeja (bdj) + Cap. bandeja inteiro >= 1 ou opcional vazio (null)
  const paoComBandeja = normalizarConfiguracaoBandejaProduto({
    setor: 'forno',
    origem: 'producao_propria',
    unidade: 'bdj',
    capacidadeBandeja: '25',
  });
  assert.deepEqual(paoComBandeja, {
    valido: true,
    permiteBandeja: true,
    unidade: 'bdj',
    unidadeControleDb: 'bandeja',
    capacidadeBandeja: 25,
  });

  const paoSemCapOpcional = normalizarConfiguracaoBandejaProduto({
    setor: 'panificacao',
    origem: 'producao_propria',
    unidade: 'un',
    capacidadeBandeja: '',
  });
  assert.deepEqual(paoSemCapOpcional, {
    valido: true,
    permiteBandeja: true,
    unidade: 'un',
    unidadeControleDb: 'unidade',
    capacidadeBandeja: null,
  });

  // Validação de Cap. bandeja inválida (0, negativo ou decimal) para pães
  for (const invalido of [0, -3, '0', '2.5', 'abc']) {
    const resInvalido = normalizarConfiguracaoBandejaProduto({
      setor: 'forno',
      origem: 'producao_propria',
      unidade: 'bdj',
      capacidadeBandeja: invalido,
    });
    assert.equal(resInvalido.valido, false);
    assert.equal(resInvalido.erro, MENSAGEM_CAPACIDADE_BANDEJA_INVALIDA);
  }

  // 5) Salgados terceirizados, doces/bolos, bebidas e demais categorias bloqueiam/limpam bdj e capacidade_bandeja -> null
  for (const caso of [
    { setor: 'salgados' as const, origem: 'terceirizado' as const },
    {
      setor: 'salgados_terceirizados' as const,
      origem: 'terceirizado' as const,
    },
    { setor: 'confeitaria' as const, origem: 'producao_propria' as const },
    { setor: 'bebidas' as const, origem: 'revenda' as const },
    { setor: 'subprodutos' as const, origem: 'producao_propria' as const },
    { setor: 'forno' as const, origem: 'terceirizado' as const },
  ]) {
    const limpo = normalizarConfiguracaoBandejaProduto({
      setor: caso.setor,
      origem: caso.origem,
      unidade: 'bdj',
      capacidadeBandeja: 20,
    });
    assert.deepEqual(limpo, {
      valido: true,
      permiteBandeja: false,
      unidade: 'un',
      unidadeControleDb: 'unidade',
      capacidadeBandeja: null,
    });
  }
});

test('Duas confirmações seguidas de reposição com quantidade personalizada mantêm o valor digitado sem resetar para o padrão e sincronizam Editar Produto', () => {
  const estado = criarEstadoInicial();
  let produtos = estado.produtos;

  // Coxinha inicia com saldo 4, mínimo 8, ideal 25 e lote padrão 15 (sugestão padrão inicial = 21)
  const coxinhaInicial = produtos.find((p) => p.id === 'coxinha-frango')!;
  assert.equal(calcularQuantidadeSugeridaReposicao(coxinhaInicial), 21);

  // Operador digita quantidade personalizada "3" no campo controlado "Repor (un)"
  let inputReporControlado = '3';

  // 1ª confirmação de reposição: lê exatamente 3 (nunca 21 ou 15)
  const qtdConfirmacao1 = extrairQuantidadeReposicaoInput(inputReporControlado);
  assert.equal(qtdConfirmacao1, 3);

  produtos = aplicarReposicaoEmLista(
    produtos,
    'coxinha-frango',
    qtdConfirmacao1!,
    '2026-12-03T18:00:00.000Z'
  );
  const coxinhaApos1 = produtos.find((p) => p.id === 'coxinha-frango')!;
  assert.equal(coxinhaApos1.quantidadeAtual, 7);

  // Mesmo após atualização de saldoAtual (Realtime) mudando a sugestão de 21 -> 18, o input permanece "3"
  assert.equal(calcularQuantidadeSugeridaReposicao(coxinhaApos1), 18);
  inputReporControlado = resolverInputReposicaoCard({
    produtoIdAnterior: 'coxinha-frango',
    produtoIdAtual: coxinhaApos1.id,
    inputAtual: inputReporControlado,
    sugestaoNovoProduto: calcularQuantidadeSugeridaReposicao(coxinhaApos1),
  });
  assert.equal(inputReporControlado, '3');

  // 2ª confirmação seguida de reposição: continua enviando exatamente 3 (7 + 3 = 10 > mínimo 8)
  const qtdConfirmacao2 = extrairQuantidadeReposicaoInput(inputReporControlado);
  assert.equal(qtdConfirmacao2, 3);

  produtos = aplicarReposicaoEmLista(
    produtos,
    'coxinha-frango',
    qtdConfirmacao2!,
    '2026-12-03T18:00:05.000Z'
  );
  const coxinhaApos2 = produtos.find((p) => p.id === 'coxinha-frango')!;
  assert.equal(coxinhaApos2.quantidadeAtual, 10);
  assert.equal(coxinhaApos2.solicitacaoReposicaoAberta, false);

  // Valores vazios, zero ou inválidos retornam null (desabilitam o botão sem injetar valor padrão oculto)
  assert.equal(extrairQuantidadeReposicaoInput(''), null);
  assert.equal(extrairQuantidadeReposicaoInput('   '), null);
  assert.equal(extrairQuantidadeReposicaoInput('0'), null);
  assert.equal(extrairQuantidadeReposicaoInput('-4'), null);
  assert.equal(extrairQuantidadeReposicaoInput('2.5'), null);

  // Só recalcula sugestão inicial quando o card troca efetivamente de produto.id
  const pao = produtos.find((p) => p.id === 'pao-frances')!;
  const inputAoTrocarProduto = resolverInputReposicaoCard({
    produtoIdAnterior: 'coxinha-frango',
    produtoIdAtual: pao.id,
    inputAtual: inputReporControlado,
    sugestaoNovoProduto: calcularQuantidadeSugeridaReposicao(pao),
  });
  assert.equal(inputAoTrocarProduto, '102');

  // Inicialização do modal "Editar Produto" reflete sempre os dados mais recentes de cada produto sem vazar estado anterior
  const formPao = inicializarFormularioModalProduto(pao);
  assert.equal(formPao.nome, 'Pão Francês');
  assert.equal(formPao.categoria, 'forno');
  assert.equal(formPao.capacidadeBandeja, '25');

  const formCoxinhaAtualizada = inicializarFormularioModalProduto(coxinhaApos2);
  assert.equal(formCoxinhaAtualizada.nome, 'Coxinha de Frango');
  assert.equal(formCoxinhaAtualizada.categoria, 'salgados');
  assert.equal(formCoxinhaAtualizada.origemProduto, 'terceirizado');
  assert.equal(formCoxinhaAtualizada.unidade, 'un');
  assert.equal(formCoxinhaAtualizada.saldoInicial, '10');
  assert.equal(formCoxinhaAtualizada.capacidadeBandeja, '');
});

test('Auditoria A2/M1/M2: teto unificado de 120 (máx. 3 dígitos), catálogo oficial de setores e Pedir para pedir_compra', () => {
  // A2: Limite máximo unificado de 120 (máx. 3 dígitos) em contagens, reposições e parâmetros de estoque
  assert.equal(LIMITE_MAXIMO_QUANTIDADE_VITRINE, 120);
  assert.equal(MAX_DIGITOS_QUANTIDADE_VITRINE, 3);
  assert.equal(limitarTresDigitosInteiros('1209'), '120');
  assert.equal(limitarTresDigitosInteiros('999'), '999');

  assert.deepEqual(validarQuantidadeContagemVitrine('0'), {
    valido: true,
    quantidade: 0,
    acimaDoMaximo: false,
  });
  assert.deepEqual(validarQuantidadeContagemVitrine('120'), {
    valido: true,
    quantidade: 120,
    acimaDoMaximo: false,
  });

  const contagemAcima = validarQuantidadeContagemVitrine('121');
  assert.equal(contagemAcima.valido, false);
  assert.equal(contagemAcima.acimaDoMaximo, true);
  assert.equal(contagemAcima.erro, MENSAGEM_LIMITE_MAXIMO_CONTAGEM);
  assert.equal(validarQuantidadeContagemVitrine('0005').valido, false);
  assert.equal(validarQuantidadeContagemVitrine(-1).valido, false);

  assert.equal(extrairQuantidadeReposicaoInput('120'), 120);
  assert.equal(extrairQuantidadeReposicaoInput('121'), null);
  assert.equal(extrairQuantidadeReposicaoInput('0005'), null);
  const reporAcima = validarQuantidadeReposicaoVitrine('121');
  assert.equal(reporAcima.valido, false);
  assert.equal(reporAcima.acimaDoMaximo, true);
  assert.equal(reporAcima.erro, MENSAGEM_LIMITE_MAXIMO_REPOSICAO);

  assert.equal(validarParametrosEstoqueProduto(10, 121).valido, false);
  assert.equal(
    normalizarConfiguracaoBandejaProduto({
      setor: 'forno',
      origem: 'producao_propria',
      unidade: 'bdj',
      capacidadeBandeja: 121,
    }).valido,
    false
  );

  // M1: Catálogo único de setores cobre 100% de ROTULO_SETOR_VITRINE (incluindo Lanches, Frios / Revenda e Outros)
  const idsCatalogo = CATALOGO_SETORES_VITRINE.map((s) => s.id);
  assert.deepEqual(idsCatalogo, Object.keys(ROTULO_SETOR_VITRINE));
  const rotulosFiltro = CATALOGO_SETORES_VITRINE.map((s) => s.rotuloFiltro);
  assert.equal(rotulosFiltro.includes('Lanches'), true);
  assert.equal(rotulosFiltro.includes('Frios / Revenda'), true);
  assert.equal(rotulosFiltro.includes('Outros'), true);

  // M2: Todos os itens em alerta entram juntos em Pedir para Repor e exibem "Pedir" (nunca "Retirar" ou "Levar")
  const revendaZerada = montarTextoNotificacaoAlerta({
    id: 'coca-cola-lata',
    nome: 'Coca-Cola Lata',
    categoria: 'bebidas',
    origem: 'revenda',
    unidade: 'un',
    saldo: 0,
    estoqueMinimo: 10,
    estoqueIdeal: 36,
  });
  assert.equal(
    revendaZerada.titulo,
    'Urgente · Pedir para Repor · Coca-Cola Lata'
  );
  assert.equal(revendaZerada.corpo.includes('Pedir +36 un'), true);
  assert.equal(revendaZerada.corpo.includes('Levar'), false);
  assert.equal(revendaZerada.titulo.includes('Retirar'), false);

  const sugestaoTerceirizado = descreverSugestaoAlertaReposicao({
    quantidadeAtual: 2,
    estoqueMinimo: 8,
    estoqueIdeal: 25,
    unidade: 'un',
    loteReposicaoPadrao: 15,
    origem: 'terceirizado',
    categoria: 'salgados',
    nivelAlertaAberto: 'atencao',
  });
  assert.equal(sugestaoTerceirizado.rotuloAcao, 'Pedir: +23 un');

  // Ao repor de volta para OK (> mínimo), o item sai imediatamente da fila de alertas
  const estadoInicial = criarEstadoInicial();
  const aposRepor = aplicarReposicaoEmLista(
    estadoInicial.produtos,
    'coxinha-frango',
    21
  );
  const visaoCoxinha = montarVisaoVitrine(aposRepor).find(
    (v) => v.id === 'coxinha-frango'
  )!;
  assert.equal(visaoCoxinha.status, 'abastecido');
  assert.equal(
    obterAlertasReposicao(aposRepor).some((a) => a.id === 'coxinha-frango'),
    false
  );
});

test('Fluxos por turno (Manhã e Tarde) listam cada contagem realizada com horário exato ao alternar entre Gestão e Balcão', () => {
  const referenciaHoje = new Date(2026, 11, 3, 18, 0, 0); // 03/12/2026

  // 1) Gestão grava Manhã às 07:45 e Tarde #1 às 14:40
  const tsManhaGestao = aplicarMarcadorTurnoEmTimestamp(
    comporTimestampDataContagemLocal(
      '2026-12-03',
      new Date(2026, 11, 3, 7, 45, 10)
    ),
    'manha'
  );
  const tsTarde1Gestao = aplicarMarcadorTurnoEmTimestamp(
    comporTimestampDataContagemLocal(
      '2026-12-03',
      new Date(2026, 11, 3, 14, 40, 13)
    ),
    'tarde'
  );
  // 2) Balcão grava Tarde #2 às 16:20
  const tsTarde2Balcao = aplicarMarcadorTurnoEmTimestamp(
    comporTimestampDataContagemLocal(
      '2026-12-03',
      new Date(2026, 11, 3, 16, 20, 5)
    ),
    'tarde'
  );

  assert.equal(extrairTurnoDeTimestampConferencia(tsManhaGestao), 'manha');
  assert.equal(extrairTurnoDeTimestampConferencia(tsTarde1Gestao), 'tarde');
  assert.equal(extrairTurnoDeTimestampConferencia(tsTarde2Balcao), 'tarde');

  const linhasBrutasDoBanco = [
    {
      id: 'db-tarde-2',
      usuarioId: 'u-balcao',
      responsavelNome: 'Atendimento Balcão',
      responsavelPapel: 'balcao' as const,
      produtoId: 'pao-frances',
      produtoNome: 'Pão Francês',
      unidade: 'bdj',
      quantidadeDigitada: 4,
      criadoEm: tsTarde2Balcao,
    },
    {
      id: 'db-tarde-1',
      usuarioId: 'u-gestao',
      responsavelNome: 'Gestão Skina do Pão',
      responsavelPapel: 'gestao' as const,
      produtoId: 'pao-frances',
      produtoNome: 'Pão Francês',
      unidade: 'bdj',
      quantidadeDigitada: 14,
      criadoEm: tsTarde1Gestao,
    },
    {
      id: 'db-manha-1',
      usuarioId: 'u-gestao',
      responsavelNome: 'Gestão Skina do Pão',
      responsavelPapel: 'gestao' as const,
      produtoId: 'pao-frances',
      produtoNome: 'Pão Francês',
      unidade: 'bdj',
      quantidadeDigitada: 28,
      criadoEm: tsManhaGestao,
    },
  ];

  const lotesRecarregados = agruparConferenciasPorLote(linhasBrutasDoBanco, 150);
  assert.equal(lotesRecarregados.length, 3);

  const dias = consolidarHistoricoPorDiaETurnos(
    vincularTurnosConhecidosConferencias(lotesRecarregados, []),
    referenciaHoje
  );
  assert.equal(dias.length, 1);

  const hoje = dias[0]!;
  assert.equal(hoje.totalCheckpoints, 3);
  assert.deepEqual(
    hoje.responsaveis.map((r) => r.rotulo),
    ['Atendimento Balcão', 'Gestão Skina do Pão']
  );

  const [manha, tarde] = hoje.turnos;
  assert.equal(manha?.possuiRegistros, true);
  assert.equal(manha?.totalCheckpoints, 1);
  assert.equal(manha?.registros[0]?.horario, '07:45');
  assert.equal(manha?.registros[0]?.itens[0]?.quantidadeDigitada, 28);
  assert.equal(manha?.responsaveis[0]?.rotulo, 'Gestão Skina do Pão');

  // Tarde lista cada uma das 2 contagens realizadas com seus respectivos horários exatos (16:20 e 14:40) e perfis
  assert.equal(tarde?.possuiRegistros, true);
  assert.equal(tarde?.totalCheckpoints, 2);
  assert.equal(tarde?.registros.length, 2);
  assert.equal(tarde?.registros[0]?.horario, '16:20');
  assert.equal(tarde?.registros[0]?.responsavelPapelRotulo, 'Equipe Balcão');
  assert.equal(tarde?.registros[1]?.horario, '14:40');
  assert.equal(
    tarde?.registros[1]?.responsavelPapelRotulo,
    'Empresária / Gestão'
  );

  // Registros legados com 'abertura' / 'troca_turno' / 'fechamento' normalizam automaticamente para 'manha' e 'tarde'
  const tsLegadoSemMarcador = new Date(2026, 11, 2, 15, 10, 0, 0).toISOString();
  const vinculadoPorIdCache = vincularTurnosConhecidosConferencias(
    [
      {
        id: 'legado-conf-99',
        usuarioId: 'u-gestao',
        criadoEm: tsLegadoSemMarcador,
        dataReferencia: '2026-12-02',
        responsavelNome: 'Gestão Skina do Pão',
        responsavelPapel: 'gestao',
        totalItens: 1,
        resumoItens: 'Pão Francês: 20',
        itens: [
          {
            produtoId: 'pao-frances',
            produtoNome: 'Pão Francês',
            unidade: 'bdj',
            quantidadeDigitada: 20,
          },
        ],
      },
    ],
    [
      {
        id: 'lote-antigo',
        conferenciaIds: ['legado-conf-99'],
        dataReferencia: '2026-12-02',
        turno: 'abertura',
        registradoEm: tsLegadoSemMarcador,
      },
    ]
  );
  assert.equal(vinculadoPorIdCache[0]?.turno, 'manha');
  assert.equal(normalizarTurnoConferencia('troca_turno'), 'tarde');
  assert.equal(normalizarTurnoConferencia('fechamento'), 'tarde');
});

test('Lote 1 [BUG-01]: contagem retroativa registra histórico sem sobrescrever saldo atual nem alertas de hoje', () => {
  const referenciaHoje = new Date(2026, 11, 4, 10, 30, 0, 0); // 04/12/2026
  assert.equal(dataEhRetroativa('2026-12-03', referenciaHoje), true);
  assert.equal(dataEhRetroativa('2026-12-04', referenciaHoje), false);
  assert.equal(
    deveSincronizarSaldoAoVivoNaContagem('2026-12-03', referenciaHoje),
    false
  );
  assert.equal(
    deveSincronizarSaldoAoVivoNaContagem('2026-12-04', referenciaHoje),
    true
  );

  const estadoInicial = criarEstadoInicial();
  // Simula vitrine ao vivo de hoje: Pão Francês abastecido (90 un, sem alerta) e Coxinha crítica (2 un, alerta aberto)
  const produtosHoje = estadoInicial.produtos.map((p) => {
    if (p.id === 'pao-frances') {
      return {
        ...p,
        quantidadeAtual: 90,
        solicitacaoReposicaoAberta: false,
        nivelAlertaAberto: null,
      };
    }
    if (p.id === 'coxinha-frango') {
      return {
        ...p,
        quantidadeAtual: 2,
        solicitacaoReposicaoAberta: true,
        nivelAlertaAberto: 'atencao' as const,
      };
    }
    return p;
  });

  // Lote retroativo de ontem (03/12/2026) com Pão Francês zerado (0) e Coxinha cheia (25)
  const itensRetroativos = [
    { produtoId: 'pao-frances', contagemFisica: 0 },
    { produtoId: 'coxinha-frango', contagemFisica: 25 },
  ];

  const aposRetroativa = aplicarContagemLoteEmProdutos(
    produtosHoje,
    itensRetroativos,
    '2026-12-03',
    '2026-12-04T15:30:00.000Z',
    referenciaHoje
  );

  // Saldo e alertas ao vivo de hoje permanecem 100% intactos
  const paoAposRetro = aposRetroativa.find((p) => p.id === 'pao-frances')!;
  const coxinhaAposRetro = aposRetroativa.find(
    (p) => p.id === 'coxinha-frango'
  )!;
  assert.equal(paoAposRetro.quantidadeAtual, 90);
  assert.equal(paoAposRetro.solicitacaoReposicaoAberta, false);
  assert.equal(coxinhaAposRetro.quantidadeAtual, 2);
  assert.equal(coxinhaAposRetro.solicitacaoReposicaoAberta, true);

  // Quando a contagem é de hoje (04/12/2026), atualiza normalmente saldo e alertas
  const aposHoje = aplicarContagemLoteEmProdutos(
    produtosHoje,
    itensRetroativos,
    '2026-12-04',
    '2026-12-04T15:30:00.000Z',
    referenciaHoje
  );
  const paoAposHoje = aposHoje.find((p) => p.id === 'pao-frances')!;
  const coxinhaAposHoje = aposHoje.find((p) => p.id === 'coxinha-frango')!;
  assert.equal(paoAposHoje.quantidadeAtual, 0);
  assert.equal(paoAposHoje.solicitacaoReposicaoAberta, true);
  assert.equal(paoAposHoje.nivelAlertaAberto, 'critico');
  assert.equal(coxinhaAposHoje.quantidadeAtual, 25);
  assert.equal(coxinhaAposHoje.solicitacaoReposicaoAberta, false);

  // Calcula saldo anterior histórico antes do timestamp retroativo sem misturar com o saldo de hoje
  const historicoConhecido = [
    {
      id: 'conf-hoje-abertura',
      usuarioId: 'u1',
      criadoEm: '2026-12-04T10:00:00.101Z',
      dataReferencia: '2026-12-04',
      responsavelNome: 'Gestão',
      totalItens: 1,
      resumoItens: 'Pão Francês: 90',
      itens: [
        {
          produtoId: 'pao-frances',
          produtoNome: 'Pão Francês',
          unidade: 'un',
          quantidadeDigitada: 90,
        },
      ],
    },
    {
      id: 'conf-ontem-abertura',
      usuarioId: 'u1',
      criadoEm: '2026-12-03T10:00:00.101Z',
      dataReferencia: '2026-12-03',
      responsavelNome: 'Gestão',
      totalItens: 1,
      resumoItens: 'Pão Francês: 42',
      itens: [
        {
          produtoId: 'pao-frances',
          produtoNome: 'Pão Francês',
          unidade: 'un',
          quantidadeDigitada: 42,
        },
      ],
    },
  ];
  assert.equal(
    obterSaldoAnteriorHistoricoProduto(
      historicoConhecido,
      'pao-frances',
      '2026-12-03T21:00:00.303Z'
    ),
    42
  );
});

test('Lote 1 [BUG-04]: seedData e schema mantêm capacidadeBandeja null fora de produção própria de pães', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');

  const estado = criarEstadoInicial();
  for (const prod of estado.produtos) {
    if (permiteBandejaProducaoPaes(prod.categoria, prod.origem)) {
      assert.equal(prod.equivalencia.capacidadeBandeja, 25);
    } else {
      assert.equal(
        prod.equivalencia.capacidadeBandeja,
        null,
        `Produto ${prod.nome} fora de pães próprios deve ter capacidadeBandeja null`
      );
    }
  }

  // Pão próprio sem capacidade informada preserva null sem virar 1
  const paoSemCap = normalizarConfiguracaoBandejaProduto({
    setor: 'panificacao',
    origem: 'producao_propria',
    unidade: 'unidade',
    capacidadeBandeja: null,
  });
  assert.equal(paoSemCap.valido, true);
  assert.equal(paoSemCap.capacidadeBandeja, null);

  const raizProjeto = path.resolve(import.meta.dirname, '../..');
  const schemaSql = fs.readFileSync(
    path.join(raizProjeto, 'src/db/schema_vitrine.sql'),
    'utf8'
  );
  const seedSql = fs.readFileSync(
    path.join(raizProjeto, 'src/db/seed_vitrine.sql'),
    'utf8'
  );
  const vercelJson = JSON.parse(
    fs.readFileSync(path.join(raizProjeto, 'vercel.json'), 'utf8')
  ) as { rewrites?: Array<{ source: string; destination: string }> };

  assert.equal(
    schemaSql.includes('chk_produtos_bandeja_apenas_paes_proprios'),
    true
  );
  assert.equal(
    schemaSql.includes('ALTER COLUMN capacidade_bandeja DROP NOT NULL'),
    true
  );
  assert.equal(
    seedSql.includes(
      "('201', 'Coxinha de Frango', 'salgados_terceirizados', 'terceirizado', 'unidade', NULL, TRUE)"
    ),
    true
  );
  assert.equal(Array.isArray(vercelJson.rewrites), true);
  assert.equal(vercelJson.rewrites?.[0]?.destination, '/index.html');
});

test('Lote 2 [BUG-03]: validarParametrosEstoqueProduto e validarEntradasParametrosEstoqueModal exigem inteiros estritos no teto 120 e rejeitam decimais, notação científica e >3 dígitos', () => {
  // Números fracionários devem falhar mesmo quando 0 <= min < ideal <= 120
  assert.equal(validarParametrosEstoqueProduto(4.9, 15).valido, false);
  assert.equal(validarParametrosEstoqueProduto(4, 15.8).valido, false);
  assert.equal(validarParametrosEstoqueProduto(2.5, 10.7).valido, false);
  assert.equal(validarParametrosEstoqueProduto(0, 1).valido, true);
  assert.equal(validarParametrosEstoqueProduto(119, 120).valido, true);
  assert.equal(validarParametrosEstoqueProduto(119, 121).valido, false);

  // Entradas de texto do NovoProdutoModal rejeitam truncamento silencioso de parseInt
  assert.equal(
    validarEntradasParametrosEstoqueModal('4.9', '15').valido,
    false
  );
  assert.equal(
    validarEntradasParametrosEstoqueModal('4', '15.8').valido,
    false
  );
  assert.equal(
    validarEntradasParametrosEstoqueModal('2e1', '50').valido,
    false
  );
  assert.equal(
    validarEntradasParametrosEstoqueModal('4', '2e1').valido,
    false
  );
  assert.equal(
    validarEntradasParametrosEstoqueModal('10un', '25').valido,
    false
  );
  assert.equal(
    validarEntradasParametrosEstoqueModal('', '15').valido,
    false
  );
  assert.equal(
    validarEntradasParametrosEstoqueModal('4', '').valido,
    false
  );
  assert.equal(
    validarEntradasParametrosEstoqueModal('4', '0').valido,
    false
  );
  assert.equal(
    validarEntradasParametrosEstoqueModal('-1', '15').valido,
    false
  );
  assert.equal(
    validarEntradasParametrosEstoqueModal('15', '15').valido,
    false
  );
  assert.equal(
    validarEntradasParametrosEstoqueModal('120', '121').valido,
    false
  );
  assert.equal(
    validarEntradasParametrosEstoqueModal('10', '121').valido,
    false
  );
  assert.equal(
    validarEntradasParametrosEstoqueModal('0004', '15').valido,
    false
  );

  const ok = validarEntradasParametrosEstoqueModal('  0 ', ' 120 ');
  assert.equal(ok.valido, true);
  assert.equal(ok.estoqueMinimo, 0);
  assert.equal(ok.estoqueIdeal, 120);
});

test('Lote 2 [CONC-03]: executarEmLotesConcorrentes respeita o limite simultâneo máximo e preserva a ordem dos resultados', async () => {
  const itens = Array.from({ length: 18 }, (_, i) => i + 1);
  let emExecucaoAgora = 0;
  let picoSimultaneo = 0;

  const resultados = await executarEmLotesConcorrentes(
    itens,
    5,
    async (valor) => {
      emExecucaoAgora += 1;
      if (emExecucaoAgora > picoSimultaneo) {
        picoSimultaneo = emExecucaoAgora;
      }
      await new Promise((resolve) => setTimeout(resolve, 6));
      emExecucaoAgora -= 1;
      return valor * 10;
    }
  );

  assert.equal(
    picoSimultaneo <= 5,
    true,
    `Concorrência máxima observada (${picoSimultaneo}) excedeu o limite 5`
  );
  assert.equal(picoSimultaneo, 5);
  assert.deepEqual(
    resultados,
    itens.map((v) => v * 10)
  );
  assert.deepEqual(
    await executarEmLotesConcorrentes([], 5, async (x) => x),
    []
  );
});

test('Lote 3 [BUG-05]: setores tapioca_lanches, frios e subprodutos persistem após reload, troca de perfil e com código PDV customizado', () => {
  // 1) Mapeamento direto 1:1 com a coluna public.produtos.categoria atualizada
  for (const setor of [
    'forno',
    'salgados',
    'tapioca_lanches',
    'confeitaria',
    'frios',
    'bebidas',
    'subprodutos',
  ] as const) {
    const dbCat = mapearCategoriaUiParaDb(setor);
    const uiRecarregada = mapearCategoriaDbParaUi(
      dbCat,
      obterOrigemPadraoPorSetor(setor),
      'Queijo Coalho Especial', // nome sem palavra "tapioca"/"lanche"
      '501' // código PDV manual sem prefixo LAN-
    );
    assert.equal(
      uiRecarregada,
      setor,
      `Setor ${setor} (DB: ${dbCat}) deveria ser restaurado fielmente após reload/troca de perfil`
    );
  }

  // 2) Fallback reversível em bancos legados onde categoria ainda é 'outros'
  const codLancheLegado = codificarCodigoReferenciaSetorLegado(
    '501',
    'tapioca_lanches'
  );
  assert.equal(codLancheLegado, 'LAN-501');
  assert.equal(decodificarCodigoPdvParaExibicao(codLancheLegado), '501');
  assert.equal(
    mapearCategoriaDbParaUi(
      'outros',
      'producao_propria',
      'Queijo Coalho Assado',
      codLancheLegado
    ),
    'tapioca_lanches'
  );

  const codFriosLegado = codificarCodigoReferenciaSetorLegado('610', 'frios');
  assert.equal(codFriosLegado, 'FRI-610');
  assert.equal(decodificarCodigoPdvParaExibicao(codFriosLegado), '610');
  assert.equal(
    mapearCategoriaDbParaUi(
      'outros',
      'producao_propria',
      'Manteiga Aviação',
      codFriosLegado
    ),
    'frios'
  );
});

test('Lote 3 [BUG-06, BUG-07, CONC-06]: agruparHistoricoConferenciasPorDia inclui turno (Manhã/Tarde) e ajustes avulsos da vitrine não poluem checkpoints formais', () => {
  const referenciaHoje = new Date(2026, 11, 4, 16, 0, 0); // 04/12/2026

  const tsManha = aplicarMarcadorTurnoEmTimestamp(
    comporTimestampDataContagemLocal(
      '2026-12-04',
      new Date(2026, 11, 4, 7, 30, 10)
    ),
    'manha'
  );
  // Dois ajustes unitários rápidos nos cards da Vitrine 2s depois e 4s depois
  const tsAvulsoPao = aplicarMarcadorAjusteAvulsoEmTimestamp(
    comporTimestampDataContagemLocal(
      '2026-12-04',
      new Date(2026, 11, 4, 7, 30, 12)
    )
  );
  const tsAvulsoCoxinha = aplicarMarcadorAjusteAvulsoEmTimestamp(
    comporTimestampDataContagemLocal(
      '2026-12-04',
      new Date(2026, 11, 4, 7, 30, 14)
    )
  );
  // Lote formal da Tarde com 2 itens que demoraram 12s entre si por oscilação de rede 4G
  const tsTardeItem1 = aplicarMarcadorTurnoEmTimestamp(
    comporTimestampDataContagemLocal(
      '2026-12-04',
      new Date(2026, 11, 4, 14, 10, 0)
    ),
    'tarde'
  );
  const tsTardeItem2 = aplicarMarcadorTurnoEmTimestamp(
    comporTimestampDataContagemLocal(
      '2026-12-04',
      new Date(2026, 11, 4, 14, 10, 12)
    ),
    'tarde'
  );

  assert.equal(ehTimestampAjusteAvulsoVitrine(tsAvulsoPao), true);
  assert.equal(ehTimestampAjusteAvulsoVitrine(tsManha), false);

  const lotes = agruparConferenciasPorLote(
    [
      {
        id: 'tr-2',
        usuarioId: 'u-gestao',
        responsavelNome: 'Gestão',
        produtoId: 'coxinha',
        produtoNome: 'Coxinha',
        unidade: 'un',
        quantidadeDigitada: 6,
        criadoEm: tsTardeItem2,
      },
      {
        id: 'tr-1',
        usuarioId: 'u-gestao',
        responsavelNome: 'Gestão',
        produtoId: 'pao',
        produtoNome: 'Pão Francês',
        unidade: 'un',
        quantidadeDigitada: 15,
        criadoEm: tsTardeItem1,
      },
      {
        id: 'av-2',
        usuarioId: 'u-gestao',
        responsavelNome: 'Gestão',
        produtoId: 'coxinha',
        produtoNome: 'Coxinha',
        unidade: 'un',
        quantidadeDigitada: 10,
        criadoEm: tsAvulsoCoxinha,
      },
      {
        id: 'av-1',
        usuarioId: 'u-gestao',
        responsavelNome: 'Gestão',
        produtoId: 'pao',
        produtoNome: 'Pão Francês',
        unidade: 'un',
        quantidadeDigitada: 22,
        criadoEm: tsAvulsoPao,
      },
      {
        id: 'ab-1',
        usuarioId: 'u-gestao',
        responsavelNome: 'Gestão',
        produtoId: 'pao',
        produtoNome: 'Pão Francês',
        unidade: 'un',
        quantidadeDigitada: 30,
        criadoEm: tsManha,
      },
    ],
    50
  );

  const formais = filtrarApenasConferenciasFormaisDeTurno(
    vincularTurnosConhecidosConferencias(lotes, [])
  );
  assert.equal(formais.length, 2);
  assert.equal(formais[0]?.turno, 'tarde');
  assert.equal(formais[0]?.totalItens, 2);
  assert.equal(formais[1]?.turno, 'manha');
  assert.equal(formais[1]?.totalItens, 1);

  const agrupadoPorDia = agruparHistoricoConferenciasPorDia(
    lotes,
    referenciaHoje
  );
  const regTarde = agrupadoPorDia[0]?.registros.find((r) => r.id === 'tr-2');
  const regAvulso = agrupadoPorDia[0]?.registros.find((r) => r.id === 'av-1');
  assert.equal(regTarde?.turno, 'tarde');
  assert.equal(regAvulso?.turno, undefined);

  const diasConsolidados = consolidarHistoricoPorDiaETurnos(
    formais,
    referenciaHoje,
    lotes
  );
  assert.equal(diasConsolidados[0]?.totalCheckpoints, 2);
  assert.equal(diasConsolidados[0]?.turnos.length, 2);
  assert.equal(diasConsolidados[0]?.turnos[0]?.totalCheckpoints, 1); // Manhã
  assert.equal(diasConsolidados[0]?.turnos[1]?.totalCheckpoints, 1); // Tarde
});

test('Lote 3 [BUG-09]: sincronizarDataReferenciaNaViradaDoDia avança hoje automaticamente e preserva datas retroativas escolhidas', () => {
  // Estava na data padrão de ontem ('2026-12-03') e virou meia-noite para '2026-12-04' -> avança!
  const avancou = sincronizarDataReferenciaNaViradaDoDia({
    dataSelecionadaAtual: '2026-12-03',
    ultimoHojeConhecido: '2026-12-03',
    novoHojeIso: '2026-12-04',
  });
  assert.equal(avancou.novaDataReferencia, '2026-12-04');
  assert.equal(avancou.novoHojeConhecido, '2026-12-04');

  // Operador escolheu manualmente data retroativa ('2026-11-30') em '2026-12-03' e virou para '2026-12-04' -> preserva '2026-11-30'!
  const preservouRetroativa = sincronizarDataReferenciaNaViradaDoDia({
    dataSelecionadaAtual: '2026-11-30',
    ultimoHojeConhecido: '2026-12-03',
    novoHojeIso: '2026-12-04',
  });
  assert.equal(preservouRetroativa.novaDataReferencia, '2026-11-30');
  assert.equal(preservouRetroativa.novoHojeConhecido, '2026-12-04');
});

test('Lote 4 [ATEN-08]: bloquearTeclasNaoInteiras impede e/E/+/-/./, e libera dígitos e teclas de navegação', () => {
  const simular = (key: string) => {
    let bloqueado = false;
    bloquearTeclasNaoInteiras({ key, preventDefault: () => { bloqueado = true; } });
    return bloqueado;
  };
  for (const tecla of ['e', 'E', '+', '-', '.', ',']) {
    assert.equal(simular(tecla), true, `tecla "${tecla}" deveria ser bloqueada`);
  }
  for (const tecla of ['0', '5', '9', 'Backspace', 'Delete', 'Tab', 'ArrowLeft', 'Enter']) {
    assert.equal(simular(tecla), false, `tecla "${tecla}" deveria ser liberada`);
  }
});

test('Lote 4 [SQL]: schema aplica tetos de estoque em estoque_vitrine e mantém um único trigger de auditoria de alertas', () => {
  const schema = readFileSync(new URL('../db/schema_vitrine.sql', import.meta.url), 'utf8');
  const migracao = readFileSync(new URL('../db/migracao_auditoria_lotes_1_4.sql', import.meta.url), 'utf8');
  for (const sql of [schema, migracao]) {
    assert.match(sql, /ALTER TABLE public\.estoque_vitrine\s+DROP CONSTRAINT IF EXISTS chk_vitra_teto_estoque_produtos/);
    assert.doesNotMatch(sql, /ALTER TABLE public\.produtos\s+DROP CONSTRAINT IF EXISTS chk_vitra_teto_estoque_produtos/);
    assert.match(sql, /chk_vitra_capacidade_bandeja_valida/);
    assert.match(sql, /chk_vitra_conferencia_sem_futuro_extremo/);
    assert.match(sql, /CREATE TRIGGER trg_proteger_auditoria_alertas/);
    assert.doesNotMatch(sql, /CREATE TRIGGER trg_vitra_proteger_alerta_update/);
  }
});

test('Botão Solicitar reposição respeita visibilidade e prioridade visual nas 3 faixas (OK, Atenção e Crítico/Zerado)', () => {
  const okExato = obterEstadoBotaoSolicitarReposicao({
    saldoAtual: 25,
    estoqueMinimo: 8,
    estoqueIdeal: 25,
    solicitacaoReposicaoAberta: false,
    nivelAlertaAberto: null,
  });
  assert.equal(okExato.faixaEstoque, 'ok');
  assert.equal(okExato.visivel, false);
  assert.equal(okExato.variante, 'oculto');

  const okComAlertaAtivo = obterEstadoBotaoSolicitarReposicao({
    saldoAtual: 25,
    estoqueMinimo: 8,
    estoqueIdeal: 25,
    solicitacaoReposicaoAberta: true,
    nivelAlertaAberto: 'atencao',
  });
  assert.equal(okComAlertaAtivo.faixaEstoque, 'ok');
  assert.equal(okComAlertaAtivo.visivel, true);
  assert.equal(okComAlertaAtivo.variante, 'discreto');
  assert.equal(okComAlertaAtivo.rotulo, 'Reposição solicitada');

  for (const saldoAtencao of [9, 16, 24]) {
    const atencao = obterEstadoBotaoSolicitarReposicao({
      saldoAtual: saldoAtencao,
      estoqueMinimo: 8,
      estoqueIdeal: 25,
      solicitacaoReposicaoAberta: false,
    });
    assert.equal(atencao.faixaEstoque, 'atencao');
    assert.equal(atencao.visivel, true);
    assert.equal(atencao.variante, 'discreto');
    assert.equal(atencao.rotulo, 'Solicitar reposição');
  }

  for (const saldoCritico of [8, 4, 1]) {
    const critico = obterEstadoBotaoSolicitarReposicao({
      saldoAtual: saldoCritico,
      estoqueMinimo: 8,
      estoqueIdeal: 25,
      solicitacaoReposicaoAberta: true,
    });
    assert.equal(critico.faixaEstoque, 'critico');
    assert.equal(critico.visivel, true);
    assert.equal(critico.variante, 'alta_prioridade');
    assert.equal(critico.zerado, false);
    assert.equal(critico.rotulo, 'Solicitar reposição');
  }

  const zerado = obterEstadoBotaoSolicitarReposicao({
    saldoAtual: 0,
    estoqueMinimo: 8,
    estoqueIdeal: 25,
  });
  assert.equal(zerado.faixaEstoque, 'critico');
  assert.equal(zerado.visivel, true);
  assert.equal(zerado.variante, 'alta_prioridade');
  assert.equal(zerado.zerado, true);
  assert.equal(zerado.nivelSolicitacao, 'critico');
  assert.equal(zerado.rotulo, 'Solicitar reposição');
});

test('Transição imediata do botão Solicitar reposição ao editar saldo ou repor item', () => {
  let produtos = criarEstadoInicial().produtos;
  const estadoBotaoCoxinha = () => {
    const item = montarVisaoVitrine(produtos).find(
      (v) => v.id === 'coxinha-frango'
    )!;
    return obterEstadoBotaoSolicitarReposicao(item);
  };

  assert.equal(estadoBotaoCoxinha().faixaEstoque, 'critico');
  assert.equal(estadoBotaoCoxinha().variante, 'alta_prioridade');

  produtos = aplicarContagemDigitadaEmLista(produtos, 'coxinha-frango', 0);
  assert.equal(estadoBotaoCoxinha().zerado, true);
  assert.equal(estadoBotaoCoxinha().variante, 'alta_prioridade');

  produtos = aplicarReposicaoEmLista(produtos, 'coxinha-frango', 15);
  assert.equal(estadoBotaoCoxinha().faixaEstoque, 'atencao');
  assert.equal(estadoBotaoCoxinha().variante, 'discreto');
  assert.equal(estadoBotaoCoxinha().visivel, true);

  produtos = aplicarReposicaoEmLista(produtos, 'coxinha-frango', 10);
  assert.equal(estadoBotaoCoxinha().faixaEstoque, 'ok');
  assert.equal(estadoBotaoCoxinha().visivel, false);
});

test('Sugestões pós-balanço incluem Zerado, Crítico e Atenção e identificam urgência nova', () => {
  const produtos = criarEstadoInicial().produtos;
  const pao = {
    ...produtos.find((produto) => produto.categoria === 'forno')!,
    quantidadeAtual: 20,
    estoqueMinimo: 5,
    estoqueIdeal: 30,
    solicitacaoReposicaoAberta: false,
    nivelAlertaAberto: null,
  };
  const salgado = {
    ...produtos.find((produto) => produto.categoria === 'salgados')!,
    quantidadeAtual: 50,
    estoqueMinimo: 10,
    estoqueIdeal: 30,
    solicitacaoReposicaoAberta: false,
    nivelAlertaAberto: null,
  };
  const bebida = {
    ...produtos.find((produto) => produto.categoria === 'bebidas')!,
    quantidadeAtual: 20,
    estoqueMinimo: 3,
    estoqueIdeal: 15,
    solicitacaoReposicaoAberta: false,
    nivelAlertaAberto: null,
  };
  const criticoAnterior = {
    ...produtos.find((produto) => produto.id !== pao.id && produto.id !== salgado.id && produto.id !== bebida.id)!,
    quantidadeAtual: 0,
    estoqueMinimo: 5,
    estoqueIdeal: 20,
    solicitacaoReposicaoAberta: false,
    nivelAlertaAberto: null,
  };

  const sugestoes = identificarSugestoesReposicaoPosBalanco(
    [pao, salgado, bebida, criticoAnterior],
    [
      { produtoId: pao.id, contagemFisica: 0 },
      { produtoId: salgado.id, contagemFisica: 10 },
      { produtoId: bebida.id, contagemFisica: 14 },
      { produtoId: criticoAnterior.id, contagemFisica: 0 },
    ]
  );

  assert.deepEqual(
    sugestoes.map((item) => [item.produtoId, item.faixa, item.novaUrgencia]),
    [
      [pao.id, 'zerado', true],
      [salgado.id, 'critico', true],
      [bebida.id, 'atencao', true],
      [criticoAnterior.id, 'zerado', false],
    ]
  );
});

test('Contagem confirmada publica o destaque pós-balanço, redireciona e oferece foco/limpeza', () => {
  const context = readFileSync(
    new URL('../context/BakeryContext.tsx', import.meta.url),
    'utf8'
  );
  const inventario = readFileSync(
    new URL('../features/InventarioDiarioView.tsx', import.meta.url),
    'utf8'
  );
  const vitrine = readFileSync(
    new URL('../features/VitrineDashboardView.tsx', import.meta.url),
    'utf8'
  );

  assert.match(context, /setSugestaoReposicaoPosBalanco\(sugestaoPosBalanco\)/);
  assert.match(context, /horarioConclusao,\s*itens: itensSugeridosReposicao/);
  assert.match(context, /obterStatusNotificacao\(\) === 'granted'/);
  assert.match(context, /dispararNotificacaoNativa\(\s*'Vitra · Reposição após balanço'/);
  assert.match(inventario, /selecionarAba\('vitrine'\)/);
  assert.match(vitrine, /data-testid="sugestao-reposicao-pos-balanco"/);
  assert.match(vitrine, /data-testid="focar-itens-sugeridos-balanco-btn"/);
  assert.match(vitrine, /data-testid="limpar-sugestao-balanco-btn"/);
  assert.match(vitrine, /focarItensBalanco && !sugestoesPorProduto\.has\(item\.id\)/);
});

test('Pós-apresentação: SQL, views e domínio garantem teto 120, painel Pedir para repor, resumo em colunas e evoluções de fluxo', () => {
  const schema = readFileSync(
    new URL('../db/schema_vitrine.sql', import.meta.url),
    'utf8'
  );
  const migracao = readFileSync(
    new URL('../db/migracao_auditoria_lotes_1_4.sql', import.meta.url),
    'utf8'
  );
  const seed = readFileSync(
    new URL('../db/seed_vitrine.sql', import.meta.url),
    'utf8'
  );
  const vitrineView = readFileSync(
    new URL('../features/VitrineDashboardView.tsx', import.meta.url),
    'utf8'
  );
  const inventarioView = readFileSync(
    new URL('../features/InventarioDiarioView.tsx', import.meta.url),
    'utf8'
  );
  const cssGlobal = readFileSync(
    new URL('../index.css', import.meta.url),
    'utf8'
  );

  // 1) Teto 120 em SQL e seed (mantendo exatamente as 6 tabelas do Supabase)
  const tabelasCriadas = Array.from(
    schema.matchAll(/CREATE TABLE IF NOT EXISTS public\.(\w+)/g)
  ).map((m) => m[1]);
  assert.deepEqual(tabelasCriadas, [
    'usuarios',
    'produtos',
    'estoque_vitrine',
    'conferencias_vitrine',
    'alertas_reposicao',
    'reposicoes_vitrine',
  ]);
  assert.match(schema, /estoque_ideal <= 120/);
  assert.match(schema, /saldo_atual BETWEEN 0 AND 120/);
  assert.match(migracao, /capacidade_bandeja BETWEEN 1 AND 120/);
  assert.match(seed, /\('101', 18, 35, 120\)/);
  assert.doesNotMatch(seed, /125/);

  // 2) Painel unificado em "Pedir para Repor" com botão "Copiar p/ WhatsApp" e prefers-reduced-motion
  assert.match(vitrineView, /Pedir para Repor \(\{alertasFiltrados\.length\}\)/);
  assert.match(vitrineView, /Copiar p\/ WhatsApp/);
  assert.doesNotMatch(vitrineView, /Retirar para Vitrine/i);
  assert.match(vitrineView, /motion-reduce:animate-none/);
  assert.match(cssGlobal, /prefers-reduced-motion: reduce/);

  // 3) Histórico de Balanços em colunas alinhadas (tabular-nums, Saldo final, Movimentação) e filtro acessível
  assert.match(inventarioView, /Saldo final/);
  assert.match(inventarioView, /Movimentação/);
  assert.match(inventarioView, /tabular-nums/);
  assert.match(inventarioView, /role="group"/);
  assert.match(inventarioView, /aria-pressed=\{ativo\}/);

  // Formatação de movimentação do dia (+ entrada / - saída)
  assert.deepEqual(
    formatarMovimentacaoResumoDia({
      unidade: 'bdj',
      entradaObservada: 10,
      saidaObservada: 24,
      movimentacaoLiquidaDia: -14,
    }),
    {
      entradaTexto: '+10',
      saidaTexto: '-24',
      neutroTexto: null,
      textoCombinado: '+10 / -24 bdj',
    }
  );
  assert.equal(
    formatarMovimentacaoResumoDia({
      unidade: 'un',
      entradaObservada: 12,
      saidaObservada: 0,
      movimentacaoLiquidaDia: 12,
    }).textoCombinado,
    '+12 un'
  );
  assert.equal(
    formatarMovimentacaoResumoDia({
      unidade: 'un',
      entradaObservada: 0,
      saidaObservada: 8,
      movimentacaoLiquidaDia: -8,
    }).textoCombinado,
    '-8 un'
  );
  assert.equal(
    formatarMovimentacaoResumoDia({
      unidade: 'un',
      entradaObservada: 0,
      saidaObservada: 0,
      movimentacaoLiquidaDia: 0,
    }).textoCombinado,
    '0 un'
  );
  assert.equal(
    formatarMovimentacaoResumoDia({
      unidade: 'un',
      entradaObservada: 0,
      saidaObservada: 0,
      movimentacaoLiquidaDia: null,
    }).textoCombinado,
    '—'
  );

  // 4) Seleção de setores, código de barras / QR e ajuste automático de entrada e saída
  const estado = criarEstadoInicial();
  assert.deepEqual(obterSetoresGiroDiario(), [
    'forno',
    'salgados',
    'tapioca_lanches',
  ]);
  assert.deepEqual(obterSetoresTerceirizados(estado.produtos), ['salgados']);

  let selecionados = alternarSelecaoSetorConferencia([], 'salgados');
  assert.deepEqual(selecionados, ['salgados']);
  selecionados = alternarSelecaoSetorConferencia(selecionados, 'forno');
  assert.deepEqual(selecionados, ['forno', 'salgados']);
  assert.equal(
    filtrarProdutosPorSetores(estado.produtos, ['salgados']).length,
    2
  );
  assert.equal(agruparProdutosPorSetor(estado.produtos).length, 4);

  assert.equal(
    extrairCodigoLimpoDeLeitura('{"codigo":"7894900011517"}'),
    '7894900011517'
  );
  assert.equal(extrairCodigoLimpoDeLeitura('VITRA:201'), '201');
  const buscaCod = localizarProdutoPorCodigoOuQr(estado.produtos, '0201');
  assert.equal(buscaCod.produtoExato?.id, 'coxinha-frango');
  assert.equal(
    localizarProdutoPorCodigoOuQr(estado.produtos, '99').alertaCodigo99,
    true
  );

  const ajusteEntrada = calcularAjusteAutomaticoConferencia(10, 18, 'un');
  assert.equal(ajusteEntrada.tipoAjuste, 'entrada');
  assert.equal(ajusteEntrada.rotuloCurto, 'Entrada +8 un');

  const ajusteSaida = calcularAjusteAutomaticoConferencia(18, 11, 'un');
  assert.equal(ajusteSaida.tipoAjuste, 'saida');
  assert.equal(ajusteSaida.rotuloCurto, 'Saída -7 un');

  const resumoLote = resumirAjustesAutomaticosLote([
    { saldoAnterior: 10, quantidadeContada: 18 },
    { saldoAnterior: 18, quantidadeContada: 11 },
    { saldoAnterior: 5, quantidadeContada: 5 },
  ]);
  assert.deepEqual(resumoLote, {
    totalConferidos: 3,
    itensComEntrada: 1,
    unidadesEntrada: 8,
    itensComSaida: 1,
    unidadesSaida: 7,
    itensSemDiferenca: 1,
  });

  // 5) Sugestão de estoque mínimo (por parâmetros do setor e por histórico de saídas, respeitando < meta <= 120)
  const sugSetor = sugerirEstoqueMinimoProduto({
    categoria: 'forno',
    estoqueIdeal: 120,
    unidade: 'un',
    capacidadeBandeja: 25,
  });
  assert.equal(sugSetor.origemCalculo, 'parametros_setor');
  assert.equal(sugSetor.minimoSugerido >= 25 && sugSetor.minimoSugerido < 120, true);

  const sugHistorico = sugerirEstoqueMinimoProduto({
    produtoId: 'coxinha-frango',
    categoria: 'salgados',
    estoqueIdeal: 25,
    unidade: 'un',
    conferenciasHistoricas: [
      {
        id: 'h1',
        usuarioId: 'u1',
        criadoEm: '2026-12-08T10:00:00.101Z',
        dataReferencia: '2026-12-08',
        responsavelNome: 'Balcão',
        totalItens: 1,
        resumoItens: 'Coxinha: 24',
        itens: [
          {
            produtoId: 'coxinha-frango',
            produtoNome: 'Coxinha de Frango',
            unidade: 'un',
            quantidadeDigitada: 24,
          },
        ],
      },
      {
        id: 'h2',
        usuarioId: 'u1',
        criadoEm: '2026-12-08T18:00:00.303Z',
        dataReferencia: '2026-12-08',
        responsavelNome: 'Balcão',
        totalItens: 1,
        resumoItens: 'Coxinha: 4',
        itens: [
          {
            produtoId: 'coxinha-frango',
            produtoNome: 'Coxinha de Frango',
            unidade: 'un',
            quantidadeDigitada: 4,
          },
        ],
      },
    ],
  });
  assert.equal(sugHistorico.origemCalculo, 'historico');
  assert.equal(sugHistorico.minimoSugerido, 9); // round(20 * 0.45) = 9

  // 6) Indicadores de validade/tempo, balanço de terceirizados e picos de fabricação quando aplicável
  const agoraRef = new Date(2026, 11, 9, 7, 30, 0); // 07:30 (pico de fornada da manhã)
  const cincoHorasAtras = new Date(agoraRef.getTime() - 5 * 3_600_000).toISOString();

  const pao = { ...estado.produtos[0]!, atualizadoEm: cincoHorasAtras };
  const indValidadePao = obterIndicadorValidadeTempoProduto(pao, agoraRef);
  assert.equal(indValidadePao.giroDiario, true);
  assert.equal(indValidadePao.exigeConferenciaFrescor, true);
  assert.equal(indValidadePao.rotuloTempoDesdeAtualizacao, 'há 5h');

  // Pico de fabricação aplicável apenas para produção própria (null para terceirizado e revenda)
  const picoPao = obterIndicadorPicoFabricacaoProduto(pao, agoraRef);
  assert.equal(picoPao?.emHorarioDePico, true);
  assert.equal(
    obterIndicadorPicoFabricacaoProduto(estado.produtos[1]!, agoraRef),
    null
  );
  assert.equal(
    obterIndicadorPicoFabricacaoProduto(estado.produtos[4]!, agoraRef),
    null
  );

  const resumoPicos = calcularResumoPicosFabricacao({
    produtos: estado.produtos,
    referenciaAgora: agoraRef,
  });
  assert.equal(resumoPicos.aplicavel, true);
  assert.equal(resumoPicos.emHorarioDePicoAgora, true);
  assert.equal(resumoPicos.bandejasPaesSugeridas > 0, true);

  const balancoTerc = calcularResumoBalancoTerceirizados({
    produtos: estado.produtos,
    referenciaHoje: agoraRef,
  });
  assert.equal(balancoTerc.aplicavel, true);
  assert.equal(balancoTerc.totalProdutos, 2);
  assert.equal(balancoTerc.saldoAtualTotal, 14);
  assert.equal(balancoTerc.itensEmAlerta, 1);
});

test('Atualizações Vitra (Itens 1 a 5): Solicitar reposição em Zerado/Crítico, scanner multiplataforma, kg exclusivo em Pães, turnos Manhã/Tarde e Fonte Grande na Gestão', () => {
  // 1) Botão Solicitar reposição funciona em Zerado, Crítico e Atenção com nivelSolicitacao e fluxo unificado
  const estadoZerado = obterEstadoBotaoSolicitarReposicao({
    saldoAtual: 0,
    estoqueMinimo: 8,
    estoqueIdeal: 25,
    solicitacaoReposicaoAberta: true,
    nivelAlertaAberto: 'critico',
  });
  assert.equal(estadoZerado.visivel, true);
  assert.equal(estadoZerado.nivelSolicitacao, 'critico');

  const estadoCritico = obterEstadoBotaoSolicitarReposicao({
    saldoAtual: 4,
    estoqueMinimo: 8,
    estoqueIdeal: 25,
    solicitacaoReposicaoAberta: true,
    nivelAlertaAberto: 'atencao',
  });
  assert.equal(estadoCritico.visivel, true);
  assert.equal(estadoCritico.nivelSolicitacao, 'critico');

  const estadoAtencao = obterEstadoBotaoSolicitarReposicao({
    saldoAtual: 15,
    estoqueMinimo: 8,
    estoqueIdeal: 25,
    solicitacaoReposicaoAberta: false,
  });
  assert.equal(estadoAtencao.visivel, true);
  assert.equal(estadoAtencao.faixaEstoque, 'atencao');
  assert.equal(estadoAtencao.nivelSolicitacao, 'atencao');

  const msgInterna = descreverConfirmacaoSolicitacaoReposicao(
    {
      nome: 'Pão Francês',
      categoria: 'forno',
      origem: 'producao_propria',
      unidade: 'un',
      quantidadeAtual: 0,
      estoqueMinimo: 35,
      estoqueIdeal: 120,
      loteReposicaoPadrao: 25,
    },
    'critico'
  );
  assert.match(msgInterna, /Zerado/);
  assert.match(msgInterna, /reposição interna \(Produção Própria\)/);
  assert.match(msgInterna, /\+120 un/);

  const msgTerceirizado = descreverConfirmacaoSolicitacaoReposicao(
    {
      nome: 'Coxinha de Frango',
      categoria: 'salgados',
      origem: 'terceirizado',
      unidade: 'un',
      quantidadeAtual: 4,
      estoqueMinimo: 8,
      estoqueIdeal: 25,
      loteReposicaoPadrao: 15,
    },
    'critico'
  );
  assert.match(msgTerceirizado, /Crítico/);
  assert.match(msgTerceirizado, /pedido ao fornecedor \(Terceirizado\)/);
  assert.match(msgTerceirizado, /\+21 un/);

  const contextoSrc = readFileSync(
    new URL('../context/BakeryContext.tsx', import.meta.url),
    'utf8'
  );
  assert.doesNotMatch(contextoSrc, /já está pendente em Pedir para repor/i);

  // 2) Scanner com getUserMedia facingMode environment + fallback @zxing/browser + playsInline e muted + input manual
  const scannerSrc = readFileSync(
    new URL('../components/modals/BarcodeScannerModal.tsx', import.meta.url),
    'utf8'
  );
  assert.match(scannerSrc, /BrowserMultiFormatReader/);
  assert.match(scannerSrc, /facingMode:\s*'environment'/);
  assert.match(scannerSrc, /playsInline/);
  assert.match(scannerSrc, /muted/);
  assert.match(scannerSrc, /Digitar código ou usar leitor/);

  // 3) Conversão em kg exclusivamente no setor de Pães ("6 bdj · 60 un · 3,00 kg")
  assert.equal(permiteConversaoKgPaes('forno', 'producao_propria'), true);
  for (const setorNaoPao of [
    'salgados',
    'tapioca_lanches',
    'confeitaria',
    'frios',
    'bebidas',
    'subprodutos',
  ] as const) {
    assert.equal(
      permiteConversaoKgPaes(
        setorNaoPao,
        obterOrigemPadraoPorSetor(setorNaoPao)
      ),
      false
    );
    assert.equal(
      normalizarPesoReferenciaPaes({
        setor: setorNaoPao,
        origem: obterOrigemPadraoPorSetor(setorNaoPao),
        pesoReferenciaKg: '0,50',
        basePesoReferencia: 'un',
      }).pesoReferenciaKg,
      null
    );
    assert.equal(
      formatarEquivalenciaBandejaPaes({
        categoria: setorNaoPao,
        origem: obterOrigemPadraoPorSetor(setorNaoPao),
        unidade: 'un',
        quantidadeAtual: 60,
        equivalencia: {
          unidadeVenda: 'un',
          capacidadeBandeja: 10,
          pesoReferenciaKg: 0.05,
          basePesoReferencia: 'un',
        },
      }),
      null
    );
  }

  assert.equal(formatarPesoKgBr(3), '3,00 kg');
  assert.equal(
    formatarEquivalenciaBandejaPaes({
      categoria: 'forno',
      origem: 'producao_propria',
      unidade: 'bdj',
      quantidadeAtual: 6,
      equivalencia: {
        unidadeVenda: 'bdj',
        capacidadeBandeja: 10,
        pesoReferenciaKg: 0.05,
        basePesoReferencia: 'un',
      },
    }),
    '6 bdj · 60 un · 3,00 kg'
  );
  assert.equal(
    formatarEquivalenciaBandejaPaes({
      categoria: 'forno',
      origem: 'producao_propria',
      unidade: 'un',
      quantidadeAtual: 60,
      equivalencia: {
        unidadeVenda: 'un',
        capacidadeBandeja: 10,
        pesoReferenciaKg: 0.5,
        basePesoReferencia: 'bdj',
      },
    }),
    '6 bdj · 60 un · 3,00 kg'
  );

  // 4) Pré-seleção automática de turno Manhã (< 12:00) e Tarde (>= 12:00), sem Troca de Turno
  assert.equal(
    obterTurnoPadraoPorHorario(new Date(2026, 11, 10, 7, 45, 0)),
    'manha'
  );
  assert.equal(
    obterTurnoPadraoPorHorario(new Date(2026, 11, 10, 11, 59, 0)),
    'manha'
  );
  assert.equal(
    obterTurnoPadraoPorHorario(new Date(2026, 11, 10, 12, 0, 0)),
    'tarde'
  );
  assert.equal(
    obterTurnoPadraoPorHorario(new Date(2026, 11, 10, 15, 20, 0)),
    'tarde'
  );

  const inventarioViewSrc = readFileSync(
    new URL('../features/InventarioDiarioView.tsx', import.meta.url),
    'utf8'
  );
  assert.doesNotMatch(inventarioViewSrc, /Troca de Turno/);
  assert.match(inventarioViewSrc, /<option value="manha">Manhã<\/option>/);
  assert.match(inventarioViewSrc, /<option value="tarde">Tarde<\/option>/);

  // 5) Acessibilidade visual disponível para Gestão (18px padrão + alto contraste) e Equipe Balcão (16px padrão inicial + ajuste rápido)
  const a11yGestaoPadrao = obterEstadoAcessibilidadeVisual('gestao');
  assert.equal(a11yGestaoPadrao.exibirControleFonte, true);
  assert.equal(a11yGestaoPadrao.fonteGrandeAtiva, true);
  assert.equal(a11yGestaoPadrao.altoContrasteAtivo, true);
  assert.equal(a11yGestaoPadrao.tamanhoFontePadraoPx, TAMANHO_FONTE_GESTAO_PADRAO);
  assert.equal(a11yGestaoPadrao.tamanhoFontePx, TAMANHO_FONTE_GESTAO_PADRAO);
  assert.equal(TAMANHO_FONTE_GESTAO_MINIMO, 16);
  assert.equal(TAMANHO_FONTE_BALCAO_PADRAO, 16);
  assert.equal(TAMANHO_FONTE_GESTAO_PADRAO, 18);
  assert.equal(TAMANHO_FONTE_GESTAO_MAXIMO, 22);
  assert.equal(limitarTamanhoFonteGestao(15), 16);
  assert.equal(limitarTamanhoFonteGestao(16), 16);
  assert.equal(limitarTamanhoFonteGestao(22), 22);
  assert.equal(limitarTamanhoFonteGestao(23), 22);
  assert.equal(limitarTamanhoFonteGestao(18.6), 19);
  assert.equal(limitarTamanhoFonteGestao(Number.NaN), 18);

  const a11yGestaoMaior = obterEstadoAcessibilidadeVisual('gestao', 22);
  assert.equal(a11yGestaoMaior.tamanhoFontePx, 22);

  const a11yBalcaoPadrao = obterEstadoAcessibilidadeVisual('balcao');
  assert.equal(a11yBalcaoPadrao.exibirControleFonte, true);
  assert.equal(a11yBalcaoPadrao.fonteGrandeAtiva, false);
  assert.equal(a11yBalcaoPadrao.altoContrasteAtivo, false);
  assert.equal(a11yBalcaoPadrao.tamanhoFontePadraoPx, TAMANHO_FONTE_BALCAO_PADRAO);
  assert.equal(a11yBalcaoPadrao.tamanhoFontePx, 16);

  const a11yBalcaoAmpliado = obterEstadoAcessibilidadeVisual('balcao', 20);
  assert.equal(a11yBalcaoAmpliado.exibirControleFonte, true);
  assert.equal(a11yBalcaoAmpliado.fonteGrandeAtiva, true);
  assert.equal(a11yBalcaoAmpliado.tamanhoFontePx, 20);

  const a11yBalcaoContraste = obterEstadoAcessibilidadeVisual('balcao', 16, true);
  assert.equal(a11yBalcaoContraste.fonteGrandeAtiva, true);
  assert.equal(a11yBalcaoContraste.altoContrasteAtivo, true);

  const a11ySemSessao = obterEstadoAcessibilidadeVisual(null);
  assert.equal(a11ySemSessao.exibirControleFonte, false);
  assert.equal(a11ySemSessao.fonteGrandeAtiva, false);
});

test('Responsividade 360px–414px: Histórico de Balanços, cabeçalhos, cartões e modais sem estouro horizontal', () => {
  const ler = (rel: string) =>
    readFileSync(new URL(rel, import.meta.url), 'utf8');
  const inventario = ler('../features/InventarioDiarioView.tsx');
  const shell = ler('../components/layout/AppShell.tsx');
  const vitrine = ler('../features/VitrineDashboardView.tsx');
  const estoque = ler('../features/EstoqueListaView.tsx');
  const modalProduto = ler('../components/modals/NovoProdutoModal.tsx');
  const scanner = ler('../components/modals/BarcodeScannerModal.tsx');
  const css = ler('../index.css');

  // RESUMO DO DIA: colunas equilibradas, min-w-0 e quebra segura nos cabeçalhos
  assert.match(inventario, /vitra-tabela-cabecalho/);
  assert.match(inventario, /grid-cols-\[minmax\(0,1fr\)_3\.75rem_5\.25rem\]/);
  assert.match(inventario, /<ul className="min-w-0 overflow-hidden divide-y/);
  assert.match(
    inventario,
    /min-w-0 break-words whitespace-normal text-right leading-tight">\s*Movimentação/
  );
  assert.match(inventario, /data-testid=\{`resumo-dia-\$\{dia\.dataIso\}`\}\s*className="min-w-0 space-y-1\.5 overflow-hidden"/);
  // Filtros de período em 2 colunas no celular estreito (sem truncar "7 dias"/"Todas")
  assert.match(inventario, /grid-cols-2 gap-1\.5[^"]*min-\[420px\]:grid-cols-4/);
  assert.doesNotMatch(inventario, /className="truncate sm:hidden"/);
  // Acordeão Ver por turno quebra linha sem cortar
  assert.match(inventario, /min-w-0 flex-1 break-words whitespace-normal leading-snug">\s*Ver por turno/);

  // Cabeçalho, barra de Fonte Grande e navegação inferior
  assert.match(shell, /data-testid="controle-tamanho-fonte-gestao"/);
  assert.match(shell, /data-testid="aumentar-fonte-gestao-btn"/);
  assert.match(shell, /data-testid="diminuir-fonte-gestao-btn"/);
  assert.match(shell, /data-testid="rotulo-controle-fonte-gestao"/);
  assert.match(shell, />\s*Fonte\s*</);
  assert.doesNotMatch(shell, /toggle-fonte-grande-gestao-btn/);
  assert.match(shell, /className="inline-flex w-fit max-w-full min-w-0 items-center gap-1/);
  assert.match(shell, /inline-flex h-12 min-h-\[48px\] min-w-\[48px\] w-12/);
  assert.doesNotMatch(shell, /className="truncate text-\[11px\] leading-none"/);
  assert.match(shell, /<main className="[^"]*min-w-0[^"]*overflow-x-hidden/);
  assert.match(vitrine, /flex[^"]*flex-col gap-3 md:flex-row md:items-center md:justify-between/);
  assert.match(estoque, /flex w-full min-w-0 flex-col gap-3 md:flex-row md:items-center md:justify-between/);
  assert.match(inventario, /flex min-w-0 flex-col gap-3 md:flex-row md:items-center md:justify-between/);
  assert.match(vitrine, /data-testid="vitrine-summary-cards"/);
  assert.match(css, /\[data-testid="vitrine-summary-cards"\] > div\s*\{\s*min-width: 0;/);
  assert.match(css, /\.vitra-a11y-gestao \.text-xs\s*\{\s*font-size: 0\.8056em;/);
  assert.match(css, /font-size: var\(--vitra-a11y-font-size, 18px\)/);

  // Cartões de Alertas e Estoque sem whitespace-nowrap nos botões de ação
  assert.doesNotMatch(vitrine, /whitespace-nowrap">Confirmar reposição/);
  assert.doesNotMatch(vitrine, /whitespace-nowrap">\{botaoSolicitar\.rotulo\}/);
  assert.match(estoque, /estoque-equivalencia-paes-[\s\S]{0,120}max-w-full min-w-0/);

  // Modais: grid de quantidades e entradas com min-w-0
  assert.doesNotMatch(modalProduto, /min-\[360px\]:grid-cols-3/);
  assert.match(modalProduto, /min-\[420px\]:grid-cols-3/);
  assert.match(scanner, /max-w-md min-w-0 space-y-4 overflow-x-hidden/);

  // CSS: cabeçalho de tabela compacto apenas na Gestão em telas estreitas
  assert.match(css, /\.vitra-a11y-gestao \.vitra-tabela-cabecalho/);
});

test('Refinamentos UI/UX: badge sem corte, alto contraste em Solicitar reposição, seletor manual de Origem, limpeza de fornadas e Estoque Atual', () => {
  const ler = (rel: string) =>
    readFileSync(new URL(rel, import.meta.url), 'utf8');
  const shell = ler('../components/layout/AppShell.tsx');
  const vitrine = ler('../features/VitrineDashboardView.tsx');
  const estoque = ler('../features/EstoqueListaView.tsx');
  const modalProduto = ler('../components/modals/NovoProdutoModal.tsx');
  const css = ler('../index.css');

  // 1) Barra inferior mobile sem overflow-hidden cortando o badge de alertas
  assert.doesNotMatch(
    shell,
    /data-testid=\{`mobile-nav-\$\{aba\}`\}[\s\S]{0,220}overflow-hidden/
  );
  assert.match(
    shell,
    /data-testid=\{`mobile-nav-\$\{aba\}`\}[\s\S]{0,220}overflow-visible/
  );
  assert.match(css, /\[data-testid="mobile-nav-vitrine-badge"\]/);
  assert.match(shell, /data-testid="alternar-contraste-leitura-btn"/);

  // 2) Solicitar reposição com preenchimento sólido de alto contraste e cartões de Pães sem fornada
  assert.match(vitrine, /bg-\[#8A3E07\] font-bold text-white/);
  assert.doesNotMatch(
    vitrine,
    /bg-\[#F5ECE2\] font-medium text-\[#6E584C\] hover:border-\[#B45309\]/
  );
  assert.match(vitrine, /!ehSetorPaes && indicadorTempo/);

  const estado = criarEstadoInicial();
  const pao = estado.produtos.find((p) => p.categoria === 'forno')!;
  const indPao = obterIndicadorValidadeTempoProduto(pao);
  assert.doesNotMatch(indPao.rotuloValidade, /Fornada 24h/i);
  assert.equal(indPao.rotuloValidade, 'Giro diário');

  // 3) Seletor manual de Origem (Produção Própria, Revenda, Terceirizado) e persistência em edição
  assert.match(modalProduto, /data-testid="novo-produto-origem-selector"/);
  assert.match(modalProduto, /OPCOES_ORIGEM_PRODUTO/);
  assert.match(modalProduto, /'producao_propria',\s*'revenda',\s*'terceirizado'/);
  assert.match(modalProduto, /data-testid="novo-produto-origem-apoio"/);

  const salgadoProprioForm = inicializarFormularioModalProduto({
    ...pao,
    id: 'salgado-proprio',
    nome: 'Empada da Casa',
    categoria: 'salgados',
    origem: 'producao_propria',
    unidade: 'un',
  });
  assert.equal(salgadoProprioForm.origemProduto, 'producao_propria');

  const paoRevendaForm = inicializarFormularioModalProduto({
    ...pao,
    id: 'pao-revenda',
    nome: 'Pão de Forma Embalado',
    categoria: 'forno',
    origem: 'revenda',
    unidade: 'bdj',
  });
  assert.equal(paoRevendaForm.origemProduto, 'revenda');
  assert.equal(paoRevendaForm.unidade, 'un');

  // 4) Estoque Atual: sem selo "Somente consulta", Pães com cabeçalho limpo e sem fornadas
  assert.doesNotMatch(estoque, /Somente consulta/);
  assert.match(estoque, /!ehSetorPaes && indicadorTempo/);
  const setorPaes = CATALOGO_SETORES_VITRINE.find((s) => s.id === 'forno')!;
  assert.equal(setorPaes.giroDescricao, 'Giro diário (bdj/un/kg)');
});

test('Auditoria Técnica & Segurança Full-Stack (Fases 1 a 3): SQL kg/bdj, RLS, erros 401/403, offline único, concorrência e PWA', () => {
  const ler = (rel: string) =>
    readFileSync(new URL(rel, import.meta.url), 'utf8');
  const schema = ler('../db/schema_vitrine.sql');
  const migracao = ler('../db/migracao_auditoria_lotes_1_4.sql');
  const service = ler('../services/vitraService.ts');
  const contexto = ler('../context/BakeryContext.tsx');
  const supabaseLib = ler('../lib/supabase.ts');
  const pwaUpdate = ler('../pwa/pwaUpdate.ts');
  const viteConfig = ler('../../vite.config.ts');
  const gitignore = ler('../../.gitignore');
  const manifest = JSON.parse(
    ler('../../public/manifest.webmanifest')
  ) as { icons: Array<{ purpose?: string }> };

  // 1) SQL: unidade_controle 'bandeja' e 'kg' restritas exclusivamente a panificacao + producao_propria
  for (const sql of [schema, migracao]) {
    assert.match(sql, /unidade_controle IN \('bandeja', 'kg'\)/);
  }

  // 2) RLS ativo nas 6 tabelas, anon revogado e mutação de produtos exclusiva para vitra_eh_gestao()
  for (const tabela of [
    'usuarios',
    'produtos',
    'estoque_vitrine',
    'conferencias_vitrine',
    'alertas_reposicao',
    'reposicoes_vitrine',
  ]) {
    assert.match(
      schema,
      new RegExp(`ALTER TABLE public\\.${tabela} ENABLE ROW LEVEL SECURITY;`)
    );
  }
  assert.match(schema, /REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;/);
  assert.match(
    schema,
    /CREATE POLICY produtos_insert_gestao ON public\.produtos[\s\S]{0,120}public\.vitra_eh_gestao\(\)/
  );
  assert.match(
    schema,
    /CREATE POLICY produtos_update_gestao ON public\.produtos[\s\S]{0,140}public\.vitra_eh_gestao\(\)/
  );
  assert.match(
    schema,
    /CREATE POLICY produtos_delete_gestao ON public\.produtos[\s\S]{0,120}public\.vitra_eh_gestao\(\)/
  );

  // 3) Nenhuma service_role exposta no cliente e .env protegido no .gitignore
  assert.doesNotMatch(supabaseLib, /service_role/i);
  assert.doesNotMatch(service, /service_role/i);
  assert.doesNotMatch(contexto, /service_role/i);
  assert.match(gitignore, /^\.env$/m);
  assert.match(gitignore, /^\.env\.local$/m);

  // 4) Preservação de erros 401/403/42501 via criarErroOperacionalSupabase e sem banner offline duplicado
  const erro403 = criarErroOperacionalSupabase(
    { code: '42501', status: 403, message: 'new row violates row-level security policy' },
    'Falha ao atualizar produto'
  );
  const diag403 = diagnosticarErroSupabase(erro403);
  assert.equal(diag403.sessaoOuPermissaoInvalida, true);

  const erro401 = criarErroOperacionalSupabase(
    { code: 'PGRST301', status: 401, message: 'JWT expired' },
    'Falha de sessão'
  );
  assert.equal(diagnosticarErroSupabase(erro401).sessaoOuPermissaoInvalida, true);

  assert.doesNotMatch(
    contexto,
    /Falha de conexão ao solicitar reposição — verifique a internet/
  );
  assert.match(contexto, /salvandoContagemLoteSyncRef/);

  // 5) Setor Outros ('subprodutos') com origem manual 'revenda' preserva categoria após reload
  assert.equal(
    mapearCategoriaDbParaUi(
      mapearCategoriaUiParaDb('subprodutos'),
      'revenda',
      'Guardanapo Folha Dupla',
      '710'
    ),
    'subprodutos'
  );

  // 6) Manifesto W3C e Service Worker iOS/Android sem callbacks inválidas nem purpose combinado depreciado
  assert.equal(
    manifest.icons.some((i) => i.purpose === 'any maskable'),
    false
  );
  assert.equal(
    manifest.icons.some((i) => i.purpose === 'maskable'),
    true
  );
  assert.doesNotMatch(pwaUpdate, /onNeedReload/);
  assert.match(pwaUpdate, /addEventListener\('controllerchange'/);
  assert.match(viteConfig, /injectRegister:\s*false/);
});

test('Teste de Estresse & Resiliência: locks síncronos anti-spam, zeros à esquerda no código 99, isolamento de sessão, debounce de abas e AudioContext único', () => {
  const ler = (rel: string) =>
    readFileSync(new URL(rel, import.meta.url), 'utf8');
  const loginView = ler('../features/LoginView.tsx');
  const appShell = ler('../components/layout/AppShell.tsx');
  const vitrineView = ler('../features/VitrineDashboardView.tsx');
  const estoqueView = ler('../features/EstoqueListaView.tsx');
  const inventarioView = ler('../features/InventarioDiarioView.tsx');
  const modalProduto = ler('../components/modals/NovoProdutoModal.tsx');
  const contexto = ler('../context/BakeryContext.tsx');
  const service = ler('../services/vitraService.ts');
  const alertsAudio = ler('../utils/alertsAudio.ts');

  // 1) Locks síncronos (useRef) contra duplo/múltiplo toque no mesmo tick do JS
  assert.match(loginView, /autenticandoSyncRef/);
  assert.match(appShell, /saindoSyncRef/);
  assert.match(modalProduto, /salvandoSyncRef/);
  assert.match(contexto, /cadastrandoProdutoSyncRef/);
  assert.match(contexto, /ultimoEnvioWhatsAppTsRef/);
  assert.match(vitrineView, /repondoSyncRef/);
  assert.match(vitrineView, /solicitandoSyncRef/);
  assert.match(estoqueView, /removendoSyncRef/);
  assert.match(inventarioView, /salvandoItemIndividualSyncRef/);

  // 2) Isolamento completo de estado pós-balanço ao deslogar / alternar perfil e debounce na troca rápida de abas
  assert.match(
    contexto,
    /const limparEstadoSessaoLocal[\s\S]{0,1200}setSugestaoReposicaoPosBalanco\(null\)/
  );
  assert.match(
    contexto,
    /const selecionarAba[\s\S]{0,350}agendarSincronizacaoTempoReal\(\)/
  );

  // 3) Reuso seguro de instância única de AudioContext com cooldown anti-spam
  assert.match(alertsAudio, /audioContextCompartilhado/);
  assert.match(alertsAudio, /INTERVALO_MINIMO_AVISO_SONORO_MS/);

  // 4) Bloqueio consistente do código 99 mesmo com zeros à esquerda ('0099', '00099') sem afetar códigos válidos ('199', '990')
  const estado = criarEstadoInicial();
  for (const variante99 of ['99', '099', '0099', '000099', 'VITRA:0099']) {
    const resCod = localizarProdutoPorCodigoOuQr(estado.produtos, variante99);
    assert.equal(
      resCod.alertaCodigo99,
      true,
      `Deveria bloquear variante "${variante99}"`
    );
  }
  assert.equal(
    buscarProdutosPreditivo(estado.produtos, '00099').alertaCodigo99,
    true
  );
  for (const validoCom99 of ['199', '990', '7894900099517']) {
    assert.equal(
      localizarProdutoPorCodigoOuQr(estado.produtos, validoCom99).alertaCodigo99,
      false,
      `Não deveria bloquear código válido "${validoCom99}"`
    );
  }
  assert.match(service, /\^0\*99\$/);
  assert.match(contexto, /\^0\*99\$/);

  // 5) Feedback explícito de margem até o teto 120 na edição inline de reposição e suporte a códigos curtos (2+ caracteres com dígito)
  assert.match(vitrineView, /vitrine-repor-erro-/);
  assert.match(inventarioView, /\[A-Za-z0-9\._-\]\{2,\}/);
});

test('Correções novas: picos exigem Pães e códigos somente de zeros são rejeitados', () => {
  const estado = criarEstadoInicial();
  const apenasNaoPaes = estado.produtos.filter(
    (produto) => produto.categoria !== 'forno'
  );
  const resumoSemPaes = calcularResumoPicosFabricacao({
    produtos: apenasNaoPaes,
  });
  assert.equal(resumoSemPaes.aplicavel, false);

  const inventarioView = readFileSync(
    new URL('../features/InventarioDiarioView.tsx', import.meta.url),
    'utf8'
  );
  const contexto = readFileSync(
    new URL('../context/BakeryContext.tsx', import.meta.url),
    'utf8'
  );
  assert.match(inventarioView, /\/\^0\+\$\//);
  assert.match(contexto, /Código inválido: informe um código diferente de zeros\./);
});

test('Lembretes de contagem disparam às 09:00 e 15:00 com tolerância e deduplicação por turno', () => {
  const manha09 = avaliarDisparoLembreteContagem({
    agora: new Date(2026, 11, 16, 9, 0),
  });
  assert.equal(manha09.deveDisparar, true);
  assert.equal(manha09.turno, 'manha');
  assert.equal(manha09.minutosAposHorario, 0);
  assert.match(manha09.chaveDeduplicacao ?? '', /_manha$/);

  const manhaJanela = avaliarDisparoLembreteContagem({
    agora: new Date(2026, 11, 16, 9, 45),
  });
  assert.equal(manhaJanela.turno, 'manha');
  assert.equal(manhaJanela.minutosAposHorario, 45);

  const manhaDuplicada = avaliarDisparoLembreteContagem({
    agora: new Date(2026, 11, 16, 9, 10),
    chavesJaDisparadas: new Set([manha09.chaveDeduplicacao!]),
  });
  assert.equal(manhaDuplicada.deveDisparar, false);

  const tarde15 = avaliarDisparoLembreteContagem({
    agora: new Date(2026, 11, 16, 15, 0),
  });
  assert.equal(tarde15.deveDisparar, true);
  assert.equal(tarde15.turno, 'tarde');
  assert.match(tarde15.chaveDeduplicacao ?? '', /_tarde$/);

  const antesDaManha = avaliarDisparoLembreteContagem({
    agora: new Date(2026, 11, 16, 8, 59),
  });
  assert.equal(antesDaManha.deveDisparar, false);
});

test('Payload de reposição leva produto, alerta, setor e aba no deep link', () => {
  const payload = montarPayloadNotificacaoRicaAlerta({
    id: 'produto-42',
    alertaId: 'alerta-17',
    nome: 'Pão francês',
    categoria: 'forno',
    unidade: 'un',
    quantidadeAtual: 2,
    estoqueMinimo: 3,
    estoqueIdeal: 12,
  });

  assert.equal(payload.data.produtoId, 'produto-42');
  assert.equal(payload.data.alertaId, 'alerta-17');
  assert.equal(payload.data.setor, 'forno');
  assert.equal(payload.data.aba, 'vitrine');
  assert.equal(
    payload.data.urlDestino,
    '/?alertaItem=produto-42&alertaId=alerta-17'
  );
  assert.deepEqual(
    extrairComandoDeepLinkDeSearchParams(
      '?alertaItem=produto-42&alertaId=alerta-17'
    ),
    {
      tipo: 'focar_item_alerta',
      produtoId: 'produto-42',
      alertaId: 'alerta-17',
    }
  );
  assert.deepEqual(
    extrairComandoDeepLinkDeMensagemSw({
      type: 'VITRA_FOCAR_ITEM',
      produtoId: 'produto-42',
      alertaId: 'alerta-17',
    }),
    {
      tipo: 'focar_item_alerta',
      produtoId: 'produto-42',
      alertaId: 'alerta-17',
    }
  );
});
