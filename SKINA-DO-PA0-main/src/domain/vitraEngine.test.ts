import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ROTULO_PEDIDO_MANUAL_BALCAO,
  agruparConferenciasPorLote,
  agruparHistoricoConferenciasPorDia,
  aplicarContagemDigitadaEmLista,
  aplicarReposicaoEmLista,
  buscarProdutosPreditivo,
  calcularNivelAlertaReposicao,
  calcularQuantidadeSugeridaReposicao,
  classificarStatusVitrine,
  classificarTipoReposicao,
  descreverSugestaoAlertaReposicao,
  gerarTextoListaWhatsApp,
  montarTextoNotificacaoAlerta,
  montarVisaoVitrine,
  obterAlertasReposicao,
  reconciliarItemInventario,
} from './vitraEngine.ts';
import { criarEstadoInicial } from '../data/seedData.ts';
import { formatarDataHoraBr } from '../utils/dataLocal.ts';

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
  // Coloca Pão Francês abastecido (100 un > mínimo 35, ideal 125) e simula alerta 'aberto' no banco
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

  // Confirma reposição (+25 => 125 > mínimo 35) -> encerra alerta e volta para abastecido
  produtos = aplicarReposicaoEmLista(
    produtos,
    'pao-frances',
    25,
    new Date().toISOString(),
    125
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

test('Classificação de fluxo separa retirar_vitrine e pedir_compra e gera lista WhatsApp sem dados financeiros', () => {
  assert.equal(
    classificarTipoReposicao({
      origem: 'producao_propria',
      categoria: 'forno',
      quantidadeAtual: 0,
      nivelAlertaAberto: 'critico',
    }),
    'retirar_vitrine'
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
    'retirar_vitrine'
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

  // Revenda sinalizada sem reserva interna (saldo > 0, porém nível 'critico') -> pedir_compra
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

test('montarTextoNotificacaoAlerta gera títulos e corpos específicos por fila operacional, origem e saldo sem dados financeiros', () => {
  // 1) Produção própria em nível de atenção -> Retirar para Vitrine
  const retirarAtencao = montarTextoNotificacaoAlerta(
    {
      id: 'pao-frances',
      nome: 'Pão Francês',
      categoria: 'forno',
      origem: 'producao_propria',
      unidade: 'un',
      quantidadeAtual: 12,
      estoqueMinimo: 35,
      estoqueIdeal: 125,
    },
    'atencao'
  );
  assert.equal(retirarAtencao.titulo, 'Retirar para Vitrine · Pão Francês');
  assert.equal(
    retirarAtencao.corpo,
    'Restam 12 un (mín: 35 un) · Levar +113 un · Panificação / Cesto'
  );

  // 2) Produção própria zerada / nível crítico -> Urgente · Retirar
  const retirarUrgenteZerado = montarTextoNotificacaoAlerta(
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
  assert.equal(retirarUrgenteZerado.titulo, 'Urgente · Retirar Bolo de Cenoura');
  assert.equal(
    retirarUrgenteZerado.corpo,
    'Restam 0 un (mín: 3 un) · Levar +10 un · Confeitaria / Vitrine Fria'
  );

  // 2b) Produção própria com saldo > 0 mas nível crítico explícito -> Urgente · Retirar
  const retirarUrgenteCritico = montarTextoNotificacaoAlerta(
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
  assert.equal(retirarUrgenteCritico.titulo, 'Urgente · Retirar Pão de Queijo');
  assert.equal(
    retirarUrgenteCritico.corpo,
    'Restam 4 un (mín: 10 un) · Levar +26 un · Panificação / Cesto'
  );

  // 3) Revenda em nível atenção (com reserva interna na geladeira) -> Retirar para Vitrine
  const revendaComReserva = montarTextoNotificacaoAlerta(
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
  assert.equal(revendaComReserva.titulo, 'Retirar para Vitrine · Coca-Cola Lata');
  assert.equal(
    revendaComReserva.corpo,
    'Restam 5 un (mín: 6 un) · Levar +13 un · Geladeira / Bebidas'
  );

  // 4) Revenda sem reserva interna (nível crítico ou zerado) -> Sem Reserva (Comprar)
  const revendaSemReserva = montarTextoNotificacaoAlerta(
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
    revendaSemReserva.titulo,
    'Sem Reserva (Comprar) · Coca-Cola Lata'
  );
  assert.equal(
    revendaSemReserva.corpo,
    'Restam 4 un (meta: 18 un) · Pedir +14 un · Geladeira / Bebidas'
  );

  // 5) Terceirizado -> Pedir ao Fornecedor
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
    'Pedir ao Fornecedor · Coxinha de Frango'
  );
  assert.equal(
    terceirizado.corpo,
    'Restam 3 un (meta: 25 un) · Pedir +22 un · Estufa Quente'
  );

  for (const notif of [
    retirarAtencao,
    retirarUrgenteZerado,
    retirarUrgenteCritico,
    revendaComReserva,
    revendaSemReserva,
    terceirizado,
  ]) {
    const combinado = `${notif.titulo} ${notif.corpo}`;
    assert.equal(combinado.includes('R$'), false);
    assert.equal(/\$\s*\d/.test(combinado), false);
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
    tipoAcaoReposicao: 'retirar_vitrine',
  });
  assert.equal(sugestaoRetiradaManual.pedidoManualSemFaltante, true);
  assert.equal(sugestaoRetiradaManual.quantidadeFaltante, null);
  assert.equal(sugestaoRetiradaManual.rotuloAcao, ROTULO_PEDIDO_MANUAL_BALCAO);
  assert.equal(sugestaoRetiradaManual.rotuloAcao.includes('+1'), false);

  // 2) Item de revenda/terceirizado com saldo igual à meta sinalizado sem reserva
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
    'Restam 19 bdj (mín: 5 bdj) · Pedido manual do balcão · Panificação / Cesto'
  );

  // 4) Quando há déficit real (saldo < meta), continua sugerindo a diferença exata
  const sugestaoComDeficit = descreverSugestaoAlertaReposicao({
    quantidadeAtual: 4,
    estoqueMinimo: 8,
    estoqueIdeal: 25,
    unidade: 'un',
    loteReposicaoPadrao: 15,
    origem: 'terceirizado',
    categoria: 'salgados',
    nivelAlertaAberto: 'atencao',
    tipoAcaoReposicao: 'pedir_compra',
  });
  assert.equal(sugestaoComDeficit.pedidoManualSemFaltante, false);
  assert.equal(sugestaoComDeficit.quantidadeFaltante, 21);
  assert.equal(sugestaoComDeficit.rotuloAcao, 'Pedir: +21 un');
});
