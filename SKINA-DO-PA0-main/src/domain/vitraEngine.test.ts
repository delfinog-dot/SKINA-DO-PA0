import test from 'node:test';
import assert from 'node:assert/strict';
import {
  agruparConferenciasPorLote,
  aplicarContagemDigitadaEmLista,
  aplicarReposicaoEmLista,
  buscarProdutosPreditivo,
  calcularNivelAlertaReposicao,
  calcularQuantidadeSugeridaReposicao,
  classificarStatusVitrine,
  classificarTipoReposicao,
  gerarTextoListaWhatsApp,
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
