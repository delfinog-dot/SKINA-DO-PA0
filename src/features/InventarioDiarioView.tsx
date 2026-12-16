import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, SetStateAction } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Clock,
  History,
  Loader2,
  RotateCcw,
  ScanLine,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import { useBakery } from '../context/BakeryContext.tsx';
import { ProductIcon } from '../components/ui/ProductIcon.tsx';
import { BarcodeScannerModal } from '../components/modals/BarcodeScannerModal.tsx';
import { NovoProdutoModal } from '../components/modals/NovoProdutoModal.tsx';
import {
  CATALOGO_SETORES_VITRINE,
  LIMITE_MAXIMO_QUANTIDADE_VITRINE,
  MAX_DIGITOS_QUANTIDADE_VITRINE,
  MENSAGEM_LIMITE_MAXIMO_CONTAGEM,
  ROTULO_CURTO_SETOR_VITRINE,
  ROTULO_TURNO_CONFERENCIA,
  agruparProdutosPorSetor,
  alternarSelecaoSetorConferencia,
  calcularAjusteAutomaticoConferencia,
  calcularResumoBalancoTerceirizados,
  consolidarHistoricoPorDiaETurnos,
  contarConferenciasPorPeriodo,
  escolherFiltroPeriodoParaData,
  filtrarApenasConferenciasFormaisDeTurno,
  filtrarConferenciasPorPeriodo,
  filtrarProdutosPorSetores,
  formatarEquivalenciaBandejaPaes,
  formatarMovimentacaoResumoDia,
  localizarProdutoPorCodigoOuQr,
  obterIndicadorValidadeTempoProduto,
  obterSetoresGiroDiario,
  obterSetoresTerceirizados,
  obterTurnoPadraoPorHorario,
  permiteBandejaProducaoPaes,
  podeGerenciarCatalogoVitrine,
  resumirAjustesAutomaticosLote,
  sincronizarDataReferenciaNaViradaDoDia,
  validarQuantidadeContagemVitrine,
  vincularTurnosConhecidosConferencias,
  type FiltroPeriodoConferencias,
  type TurnoConferenciaVitrine,
} from '../domain/vitraEngine.ts';
import {
  bloquearTeclasNaoInteiras,
  limitarTresDigitosInteiros,
} from '../utils/a11yHooks.ts';
import type {
  CategoriaProdutoVitrine,
  RegistroInventarioDiario,
} from '../types/bakery.ts';
import {
  dataLocalIso,
  formatarDataContagemConfirmacaoBr,
  formatarHoraBr,
  normalizarDataReferenciaIso,
} from '../utils/dataLocal.ts';

type TurnoContagem = TurnoConferenciaVitrine;

const LABEL_TURNO: Record<TurnoContagem, string> = ROTULO_TURNO_CONFERENCIA;

const OPCOES_FILTRO_PERIODO: ReadonlyArray<{
  id: FiltroPeriodoConferencias;
  rotulo: string;
  rotuloCurto: string;
}> = [
  { id: 'hoje', rotulo: 'Hoje', rotuloCurto: 'Hoje' },
  { id: '7dias', rotulo: 'Últimos 7 dias', rotuloCurto: '7 dias' },
  { id: 'mes', rotulo: 'Último mês', rotuloCurto: 'Mês' },
  { id: 'todas', rotulo: 'Todas', rotuloCurto: 'Todas' },
];

const ROTULO_FILTRO_PERIODO: Record<FiltroPeriodoConferencias, string> = {
  hoje: 'Hoje',
  '7dias': 'Últimos 7 dias',
  mes: 'Último mês',
  todas: 'Todas',
};

function sufixoUnidade(p: {
  categoria: CategoriaProdutoVitrine;
  origem?: 'producao_propria' | 'terceirizado' | 'revenda';
  unidade: string;
}): string {
  return permiteBandejaProducaoPaes(p.categoria, p.origem)
    ? ` ${p.unidade}`
    : '';
}

export function InventarioDiarioView() {
  const {
    estado,
    perfilAtivo,
    cadastrarProdutoManual,
    ultimasConferencias,
    carregandoVitrine,
    salvandoContagemLote,
    produtosEmOperacao,
    salvarContagemVitrine,
    atualizarQuantidadeDireta,
    notificar,
    selecionarAba,
    rascunhoContagem,
    atualizarRascunhoContagem,
    limparRascunhoContagem,
    focoDeepLinkTurnoBalanco,
    consumirFocoDeepLinkTurnoBalanco,
  } = useBakery();

  const [hojeIso, setHojeIso] = useState<string>(() => dataLocalIso());
  const ultimoHojeConhecidoRef = useRef<string>(hojeIso);
  useEffect(() => {
    if (!focoDeepLinkTurnoBalanco) return;
    setTurno(focoDeepLinkTurnoBalanco.turno);
    consumirFocoDeepLinkTurnoBalanco();
  }, [
    focoDeepLinkTurnoBalanco,
    consumirFocoDeepLinkTurnoBalanco,
  ]);
  const dataReferencia = rascunhoContagem.dataReferencia || hojeIso;
  const setDataReferencia = (valor: SetStateAction<string>) => {
    atualizarRascunhoContagem((atual) => ({
      ...atual,
      dataReferencia:
        typeof valor === 'function' ? valor(atual.dataReferencia) : valor,
    }));
  };
  const turno = rascunhoContagem.turno;
  const setTurno = (valor: SetStateAction<TurnoContagem>) => {
    atualizarRascunhoContagem((atual) => ({
      ...atual,
      turno: typeof valor === 'function' ? valor(atual.turno) : valor,
    }));
  };
  const descricaoContagem = rascunhoContagem.descricao;
  const setDescricaoContagem = (valor: SetStateAction<string>) => {
    atualizarRascunhoContagem((atual) => ({
      ...atual,
      descricao:
        typeof valor === 'function' ? valor(atual.descricao) : valor,
    }));
  };
  const [setoresSelecionados, setSetoresSelecionados] = useState<
    CategoriaProdutoVitrine[]
  >([]);
  const [avisosSaldoMudou, setAvisosSaldoMudou] = useState<
    Record<string, number>
  >({});
  const [termoBuscaOuCodigo, setTermoBuscaOuCodigo] = useState<string>('');
  const [scannerAberto, setScannerAberto] = useState<boolean>(false);
  const [avisoFiltroSetor, setAvisoFiltroSetor] = useState<string | null>(null);
  const [codigoConfirmadoLeitura, setCodigoConfirmadoLeitura] = useState<
    string | null
  >(null);
  const [modalCadastroAberto, setModalCadastroAberto] = useState(false);
  const [codigoParaCadastro, setCodigoParaCadastro] = useState('');
  const [codigoRecemCadastrado, setCodigoRecemCadastrado] = useState<
    string | null
  >(null);
  const [produtoDestaqueId, setProdutoDestaqueId] = useState<string | null>(
    null
  );
  const [salvandoItemIndividualId, setSalvandoItemIndividualId] = useState<
    string | null
  >(null);
  const salvandoItemIndividualSyncRef = useRef<boolean>(false);

  const produtoEmFocoRef = useRef<string | null>(null);
  const saldosSincronizadosRef = useRef<Record<string, number>>({});
  const inputDestaqueRef = useRef<HTMLInputElement | null>(null);
  const inputBuscaCodigoRef = useRef<HTMLInputElement | null>(null);
  const inputDescricaoRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const verificarViradaDoDia = () => {
      const novoHoje = dataLocalIso();
      if (novoHoje === ultimoHojeConhecidoRef.current) {
        return;
      }
      const anterior = ultimoHojeConhecidoRef.current;
      ultimoHojeConhecidoRef.current = novoHoje;
      setHojeIso(novoHoje);
      setDataReferencia((atual) =>
        sincronizarDataReferenciaNaViradaDoDia({
          dataSelecionadaAtual: atual,
          ultimoHojeConhecido: anterior,
          novoHojeIso: novoHoje,
        }).novaDataReferencia
      );
    };

    const handleVisibilidade = () => {
      if (document.visibilityState === 'visible') {
        verificarViradaDoDia();
      }
    };

    window.addEventListener('focus', verificarViradaDoDia);
    document.addEventListener('visibilitychange', handleVisibilidade);
    const timerId = window.setInterval(verificarViradaDoDia, 30_000);

    return () => {
      window.removeEventListener('focus', verificarViradaDoDia);
      document.removeEventListener('visibilitychange', handleVisibilidade);
      window.clearInterval(timerId);
    };
  }, []);

  const contagens = useMemo<Record<string, string>>(
    () =>
      Object.fromEntries(
        Object.entries(rascunhoContagem.contagens).map(([id, item]) => [
          id,
          item.valor,
        ])
      ),
    [rascunhoContagem.contagens]
  );

  const setContagens = (
    atualizacao: SetStateAction<Record<string, string>>
  ) => {
    atualizarRascunhoContagem((atual) => {
      const atualValores = Object.fromEntries(
        Object.entries(atual.contagens).map(([id, item]) => [id, item.valor])
      );
      const proximos =
        typeof atualizacao === 'function'
          ? atualizacao(atualValores)
          : atualizacao;
      const contagensNovas: Record<
        string,
        { valor: string; saldoBase: number }
      > = {};
      for (const [id, valor] of Object.entries(proximos)) {
        contagensNovas[id] = {
          valor,
          saldoBase:
            atual.contagens[id]?.saldoBase ??
            estado.produtos.find((produto) => produto.id === id)
              ?.quantidadeAtual ??
            0,
        };
      }
      return { ...atual, contagens: contagensNovas };
    });
  };

  useEffect(() => {
    atualizarRascunhoContagem((atual) => {
      let alterou = false;
      const nextContagens = { ...atual.contagens };
      const avisosNovos: Record<string, number> = {};

      for (const p of estado.produtos) {
        const atualItem = nextContagens[p.id];
        if (!atualItem) {
          nextContagens[p.id] = {
            valor: String(p.quantidadeAtual),
            saldoBase: p.quantidadeAtual,
          };
          alterou = true;
          continue;
        }

        const usuarioEditou =
          atualItem.valor !== String(atualItem.saldoBase);
        if (!usuarioEditou && atualItem.saldoBase !== p.quantidadeAtual) {
          nextContagens[p.id] = {
            valor: String(p.quantidadeAtual),
            saldoBase: p.quantidadeAtual,
          };
          alterou = true;
        } else if (usuarioEditou && atualItem.saldoBase !== p.quantidadeAtual) {
          nextContagens[p.id] = {
            ...atualItem,
            saldoBase: p.quantidadeAtual,
          };
          avisosNovos[p.id] = p.quantidadeAtual;
          alterou = true;
        }
      }

      setAvisosSaldoMudou(avisosNovos);
      return alterou ? { ...atual, contagens: nextContagens } : atual;
    });
  }, [estado.produtos, atualizarRascunhoContagem]);

  const [ultimaContagem, setUltimaContagem] =
    useState<RegistroInventarioDiario | null>(null);
  const [filtroPeriodo, setFiltroPeriodo] =
    useState<FiltroPeriodoConferencias>('todas');
  const [diasFluxoAberto, setDiasFluxoAberto] = useState<
    Record<string, boolean>
  >({});
  const [turnosAbertos, setTurnosAbertos] = useState<Record<string, boolean>>(
    {}
  );
  const [erroValidacaoContagem, setErroValidacaoContagem] = useState<
    string | null
  >(null);

  useEffect(() => {
    setUltimaContagem(null);
    setErroValidacaoContagem(null);
    setProdutoDestaqueId(null);
  }, [perfilAtivo?.id]);

  // Iniciar Nova Contagem limpa rascunhos, foca na descrição opcional e sincroniza saldos atuais
  const handleIniciarNovaContagem = () => {
    limparRascunhoContagem();
    const mapaAtual: Record<string, string> = {};
    for (const p of estado.produtos) {
      mapaAtual[p.id] = String(p.quantidadeAtual);
    }
    setContagens(mapaAtual);
    setDescricaoContagem('');
    setTermoBuscaOuCodigo('');
    setProdutoDestaqueId(null);
    setUltimaContagem(null);
    setErroValidacaoContagem(null);
    setDataReferencia(hojeIso);
    setTurno(obterTurnoPadraoPorHorario());
    window.setTimeout(() => {
      inputDescricaoRef.current?.focus();
    }, 60);
  };

  const resultadoBuscaCodigo = useMemo(
    () => localizarProdutoPorCodigoOuQr(estado.produtos, termoBuscaOuCodigo),
    [estado.produtos, termoBuscaOuCodigo]
  );

  // Seleciona e traz para o topo um item localizado por código de barras / QR Code / busca exata
  const focarProdutoConferencia = useCallback(
    (produtoId: string) => {
      const alvo = estado.produtos.find((p) => p.id === produtoId);
      if (!alvo) return;
      const filtroEscondeAlvo =
        setoresSelecionados.length > 0 &&
        !setoresSelecionados.includes(alvo.categoria);
      if (filtroEscondeAlvo) {
        setSetoresSelecionados([]);
        setAvisoFiltroSetor(
          `Filtro de setor alterado para "Todos os setores" para exibir ${alvo.nome}.`
        );
      } else {
        setAvisoFiltroSetor(null);
      }
      setProdutoDestaqueId(alvo.id);
      window.setTimeout(() => {
        inputDestaqueRef.current?.focus();
        inputDestaqueRef.current?.select();
      }, 80);
    },
    [estado.produtos, setoresSelecionados]
  );

  const handleCodigoEscaneado = useCallback(
    (codigoLimpo: string) => {
      setScannerAberto(false);
      const res = localizarProdutoPorCodigoOuQr(estado.produtos, codigoLimpo);
      if (res.alertaCodigo99) {
        setTermoBuscaOuCodigo('99');
        notificar(
          'erro',
          'Código 99 (Produto Diverso) não é permitido na conferência.'
        );
        return;
      }
      if (res.produtoExato) {
        setTermoBuscaOuCodigo('');
        focarProdutoConferencia(res.produtoExato.id);
        notificar(
          'sucesso',
          `Item localizado: ${res.produtoExato.nome} (saldo anterior: ${res.produtoExato.quantidadeAtual} ${res.produtoExato.unidade}).`
        );
        return;
      }
      setTermoBuscaOuCodigo(codigoLimpo);
      if (res.sugestoes.length === 0) {
        setCodigoConfirmadoLeitura(codigoLimpo);
        setProdutoDestaqueId(null);
      }
      if (res.sugestoes.length === 1 && res.sugestoes[0]) {
        focarProdutoConferencia(res.sugestoes[0].id);
      } else {
        if (res.sugestoes.length > 1) setProdutoDestaqueId(null);
        notificar(
          'alerta',
          res.sugestoes.length === 0
            ? `Código ${codigoLimpo} não encontrado no catálogo.`
            : `Nenhum código exato encontrado para "${codigoLimpo}". Verifique os resultados filtrados.`
        );
      }
    },
    [estado.produtos, focarProdutoConferencia, notificar]
  );

  // Suporta leitor USB/Bluetooth com Enter ou confirmação manual na barra de código
  const handleSubmitBuscaCodigo = (e: FormEvent) => {
    e.preventDefault();
    if (!termoBuscaOuCodigo.trim()) return;
    if (resultadoBuscaCodigo.alertaCodigo99) {
      notificar(
        'erro',
        'Código 99 (Produto Diverso) não é permitido na conferência.'
      );
      return;
    }
    const alvo =
      resultadoBuscaCodigo.produtoExato ??
      (resultadoBuscaCodigo.sugestoes.length === 1
        ? resultadoBuscaCodigo.sugestoes[0] ?? null
        : null);
    if (alvo) {
      focarProdutoConferencia(alvo.id);
      setTermoBuscaOuCodigo('');
      return;
    }
    setProdutoDestaqueId(null);
    if (resultadoBuscaCodigo.sugestoes.length === 0) {
      setProdutoDestaqueId(null);
      setCodigoConfirmadoLeitura(resultadoBuscaCodigo.codigoExtraido);
      notificar(
        'alerta',
        `Código ${resultadoBuscaCodigo.codigoExtraido} não encontrado no catálogo.`
      );
    }
  };

  // Casamento automático ao digitar/ler um código completo (leitor USB, colagem)
  useEffect(() => {
    const termo = termoBuscaOuCodigo.trim();
    if (!/^\d{6,}$/.test(termo)) return;
    const res = localizarProdutoPorCodigoOuQr(estado.produtos, termo);
    if (res.produtoExato) {
      focarProdutoConferencia(res.produtoExato.id);
      setTermoBuscaOuCodigo('');
    }
  }, [termoBuscaOuCodigo, estado.produtos, focarProdutoConferencia]);

  const codigoNaoEncontrado =
    termoBuscaOuCodigo.trim() !== '' &&
    !resultadoBuscaCodigo.alertaCodigo99 &&
    resultadoBuscaCodigo.sugestoes.length === 0;

  const podeCadastrarProduto = podeGerenciarCatalogoVitrine(
    perfilAtivo?.papel
  );
  const pareceCodigo = /^(?=.*\d)[A-Za-z0-9._-]{2,}$/.test(
    resultadoBuscaCodigo.codigoExtraido
  );
  const mostrarCardCodigoNovo =
    codigoNaoEncontrado &&
    !/^0+$/.test(resultadoBuscaCodigo.codigoExtraido) &&
    pareceCodigo &&
    (codigoConfirmadoLeitura === resultadoBuscaCodigo.codigoExtraido ||
      /^\d{8,}$/.test(resultadoBuscaCodigo.codigoExtraido));

  const handleCadastrarProdutoNovo = async (
    params: Parameters<typeof cadastrarProdutoManual>[0]
  ) => {
    const res = await cadastrarProdutoManual(params);
    if (res.ok) {
      setCodigoRecemCadastrado(params.codigoPdv.trim());
    }
    return res;
  };

  // Após cadastrar, seleciona automaticamente o item recém-criado no Balanço
  useEffect(() => {
    if (!codigoRecemCadastrado) return;
    const res = localizarProdutoPorCodigoOuQr(
      estado.produtos,
      codigoRecemCadastrado
    );
    if (res.produtoExato) {
      focarProdutoConferencia(res.produtoExato.id);
      setTermoBuscaOuCodigo('');
      setCodigoConfirmadoLeitura(null);
      setCodigoRecemCadastrado(null);
    }
  }, [codigoRecemCadastrado, estado.produtos, focarProdutoConferencia]);

  // Produtos incluídos na conferência pelos setores selecionados
  const produtosDosSetores = useMemo(
    () => filtrarProdutosPorSetores(estado.produtos, setoresSelecionados),
    [estado.produtos, setoresSelecionados]
  );

  // Produtos visíveis na lista considerando também o filtro textual
  const produtosVisiveisLista = useMemo(() => {
    if (!termoBuscaOuCodigo.trim()) {
      return produtosDosSetores;
    }
    if (resultadoBuscaCodigo.alertaCodigo99) {
      return [];
    }
    const idsSugeridos = new Set(
      resultadoBuscaCodigo.sugestoes.map((p) => p.id)
    );
    // Busca ativa ignora o filtro de setor para não ocultar o item encontrado
    return estado.produtos.filter((p) => idsSugeridos.has(p.id));
  }, [produtosDosSetores, estado.produtos, termoBuscaOuCodigo, resultadoBuscaCodigo]);

  const gruposConferenciaPorSetor = useMemo(
    () => agruparProdutosPorSetor(produtosVisiveisLista),
    [produtosVisiveisLista]
  );

  const produtoDestaque = useMemo(
    () =>
      produtoDestaqueId
        ? estado.produtos.find((p) => p.id === produtoDestaqueId) ?? null
        : null,
    [estado.produtos, produtoDestaqueId]
  );

  const produtosComErroLimite = useMemo(() => {
    const invalidos: string[] = [];
    for (const p of produtosDosSetores) {
      const rawVal = contagens[p.id] ?? String(p.quantidadeAtual);
      if (rawVal.trim() === '') continue;
      const validacao = validarQuantidadeContagemVitrine(rawVal);
      if (!validacao.valido) {
        invalidos.push(p.nome);
      }
    }
    return invalidos;
  }, [produtosDosSetores, contagens]);

  const possuiContagemForaDoLimite = produtosComErroLimite.length > 0;

  // Resumo ao vivo dos ajustes automáticos (apenas Entradas e Saídas)
  const resumoAjustesPrevistos = useMemo(() => {
    const pares = produtosDosSetores.map((p) => {
      const raw = contagens[p.id] ?? String(p.quantidadeAtual);
      const val = validarQuantidadeContagemVitrine(raw);
      return {
        saldoAnterior: p.quantidadeAtual,
        quantidadeContada:
          val.valido && val.quantidade !== null
            ? val.quantidade
            : p.quantidadeAtual,
      };
    });
    return resumirAjustesAutomaticosLote(pares);
  }, [produtosDosSetores, contagens]);

  // Confirmação imediata de 1 item individual (ideal após escanear código de barras)
  const handleConfirmarItemIndividual = async (produtoId: string) => {
    const prod = estado.produtos.find((p) => p.id === produtoId);
    if (
      !prod ||
      salvandoContagemLote ||
      salvandoItemIndividualId ||
      salvandoItemIndividualSyncRef.current
    ) {
      return;
    }

    const raw = contagens[prod.id] ?? String(prod.quantidadeAtual);
    const val = validarQuantidadeContagemVitrine(raw);
    if (!val.valido || val.quantidade === null) {
      setErroValidacaoContagem(
        `${prod.nome}: ${val.erro ?? MENSAGEM_LIMITE_MAXIMO_CONTAGEM}`
      );
      return;
    }

    salvandoItemIndividualSyncRef.current = true;
    setSalvandoItemIndividualId(prod.id);
    try {
      const res = await atualizarQuantidadeDireta(prod.id, val.quantidade);
      if (res.ok) {
        setProdutoDestaqueId(null);
        window.setTimeout(() => {
          inputBuscaCodigoRef.current?.focus();
        }, 60);
      }
    } finally {
      salvandoItemIndividualSyncRef.current = false;
      setSalvandoItemIndividualId(null);
    }
  };

  const handleSalvar = async (e: FormEvent) => {
    e.preventDefault();
    setErroValidacaoContagem(null);
    if (salvandoContagemLote || produtosDosSetores.length === 0) return;

    const dataEscolhidaIso = normalizarDataReferenciaIso(dataReferencia);

    const contagensNumericas: Record<string, number> = {};
    const idsIncluidos: string[] = [];

    for (const p of produtosDosSetores) {
      idsIncluidos.push(p.id);
      const rawVal = contagens[p.id] ?? String(p.quantidadeAtual);
      if (rawVal.trim() === '') {
        contagensNumericas[p.id] = p.quantidadeAtual;
        continue;
      }
      const validacao = validarQuantidadeContagemVitrine(rawVal);
      if (!validacao.valido || validacao.quantidade === null) {
        setErroValidacaoContagem(
          `${p.nome}: ${validacao.erro ?? MENSAGEM_LIMITE_MAXIMO_CONTAGEM}`
        );
        return;
      }
      contagensNumericas[p.id] = validacao.quantidade;
    }

    const res = await salvarContagemVitrine({
      dataReferencia: dataEscolhidaIso,
      turno,
      contagensPorProduto: contagensNumericas,
      descricao: descricaoContagem.trim() || undefined,
      setoresSelecionados:
        setoresSelecionados.length > 0 ? setoresSelecionados : undefined,
      produtoIdsIncluidos: idsIncluidos,
    });

    if (res.ok && res.dados) {
      setUltimaContagem(res.dados);
      setProdutoDestaqueId(null);
      setFiltroPeriodo((atual) =>
        escolherFiltroPeriodoParaData(atual, res.dados!.dataReferencia)
      );
      selecionarAba('vitrine');
    }
  };

  const referenciaHojeMemo = useMemo(() => {
    const [ano, mes, dia] = hojeIso.split('-').map(Number);
    return new Date(ano || 2026, (mes || 1) - 1, dia || 1, 12, 0, 0);
  }, [hojeIso]);

  const conferenciasComTurno = useMemo(
    () =>
      vincularTurnosConhecidosConferencias(
        ultimasConferencias,
        estado.inventarios
      ),
    [ultimasConferencias, estado.inventarios]
  );

  const conferenciasFormaisTurno = useMemo(
    () => filtrarApenasConferenciasFormaisDeTurno(conferenciasComTurno),
    [conferenciasComTurno]
  );

  const contagensPorPeriodo = useMemo(
    () =>
      contarConferenciasPorPeriodo(
        conferenciasFormaisTurno,
        referenciaHojeMemo
      ),
    [conferenciasFormaisTurno, referenciaHojeMemo]
  );

  const conferenciasFiltradas = useMemo(
    () =>
      filtrarConferenciasPorPeriodo(
        conferenciasFormaisTurno,
        filtroPeriodo,
        referenciaHojeMemo
      ),
    [conferenciasFormaisTurno, filtroPeriodo, referenciaHojeMemo]
  );

  const diasConsolidados = useMemo(
    () =>
      consolidarHistoricoPorDiaETurnos(
        conferenciasFiltradas,
        referenciaHojeMemo,
        conferenciasComTurno
      ),
    [conferenciasFiltradas, conferenciasComTurno, referenciaHojeMemo]
  );

  const resumoTerceirizados = useMemo(
    () =>
      calcularResumoBalancoTerceirizados({
        produtos: estado.produtos,
        conferencias: conferenciasComTurno,
        referenciaHoje: referenciaHojeMemo,
      }),
    [estado.produtos, conferenciasComTurno, referenciaHojeMemo]
  );

  const setoresTerceirizados = useMemo(
    () => obterSetoresTerceirizados(estado.produtos),
    [estado.produtos]
  );

  const alternarFluxoDoDia = (dataIso: string) => {
    setDiasFluxoAberto((prev) => ({
      ...prev,
      [dataIso]: !prev[dataIso],
    }));
  };

  const alternarTurnoDoDia = (
    dataIso: string,
    turnoItem: TurnoConferenciaVitrine
  ) => {
    const chave = `${dataIso}:${turnoItem}`;
    setTurnosAbertos((prev) => ({
      ...prev,
      [chave]: !(prev[chave] ?? true),
    }));
  };

  const todosSetoresAtivos =
    setoresSelecionados.length === 0 ||
    setoresSelecionados.length === CATALOGO_SETORES_VITRINE.length;

  const apenasTerceirizadosAtivo =
    !todosSetoresAtivos &&
    setoresSelecionados.length === setoresTerceirizados.length &&
    setoresTerceirizados.every((s) => setoresSelecionados.includes(s));

  return (
    <section
      aria-labelledby="contagem-heading"
      data-testid="contagem-digitada-view"
      className="w-full max-w-full min-w-0 space-y-3.5 overflow-x-hidden sm:space-y-4"
    >
      {/* Cabeçalho com botão Nova contagem */}
      <div className="flex min-w-0 flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="w-full min-w-0 md:flex-1">
          <h1
            id="contagem-heading"
            className="max-w-full break-words text-lg font-bold tracking-tight text-[#2C1E18] sm:text-xl"
          >
            Balanço & Conferência
          </h1>
          <p className="max-w-full break-words text-xs text-[#6E584C]">
            Contagem manual ou via código de barras com ajuste automático de
            entrada e saída
          </p>
        </div>

        <button
          type="button"
          onClick={handleIniciarNovaContagem}
          disabled={salvandoContagemLote}
          data-testid="nova-contagem-btn"
          className="inline-flex min-h-[44px] w-fit max-w-full min-w-0 touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-[#DFD2C2] bg-[#FBF6EF] px-3.5 py-2 text-xs font-semibold text-[#4A3228] shadow-vitra transition-colors hover:bg-[#EDE0D1] disabled:opacity-50"
        >
          <RotateCcw className="h-3.5 w-3.5 shrink-0 text-[#C86D51]" />
          <span className="break-words whitespace-normal">Nova contagem</span>
        </button>
      </div>

      {/* Resumo compacto de Balanço de Terceirizados quando aplicável */}
      {resumoTerceirizados.aplicavel && (
        <div className="grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-2">
          {resumoTerceirizados.aplicavel && (
            <div
              data-testid="balanco-terceirizados-card"
              className="flex min-w-0 flex-col justify-between gap-2 overflow-hidden rounded-2xl border border-[#C86D51]/35 bg-[#FBF6EF] p-3.5 shadow-vitra"
            >
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <ShoppingBag className="h-4 w-4 shrink-0 text-[#9A3F24]" />
                  <h2 className="min-w-0 break-words whitespace-normal text-xs font-bold uppercase tracking-wide text-[#2C1E18]">
                    Balanço de Terceirizados
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSetoresSelecionados(setoresTerceirizados)}
                  className={`min-h-[32px] max-w-full shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    apenasTerceirizadosAtivo
                      ? 'bg-[#C86D51] text-[#FAF4EC]'
                      : 'border border-[#C86D51]/35 bg-[#F5ECE2] text-[#9A3F24] hover:bg-[#EDE0D1]'
                  }`}
                >
                  {apenasTerceirizadosAtivo
                    ? 'Setor filtrado'
                    : 'Conferir setor'}
                </button>
              </div>

              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums text-[#6E584C]">
                <span>
                  Vitrine:{' '}
                  <strong className="font-bold text-[#2C1E18]">
                    {resumoTerceirizados.saldoAtualTotal} un
                  </strong>{' '}
                  / {resumoTerceirizados.metaIdealTotal} un
                </span>
                <span className="font-semibold text-[#2A4C32]">
                  +{resumoTerceirizados.entradasHoje} un hoje
                </span>
                <span className="font-semibold text-[#9A2F1B]">
                  -{resumoTerceirizados.saidasHoje} un hoje
                </span>
                {resumoTerceirizados.itensEmAlerta > 0 && (
                  <span className="rounded-md bg-[#FCE8E4] px-1.5 py-0.5 text-[11px] font-bold text-[#9A2F1B]">
                    {resumoTerceirizados.itensEmAlerta} em alerta
                  </span>
                )}
              </div>
            </div>
          )}

        </div>
      )}

      {carregandoVitrine && estado.produtos.length === 0 ? (
        <div
          role="status"
          aria-live="polite"
          className="flex min-h-[160px] flex-col items-center justify-center gap-3 rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] p-6 text-center shadow-vitra"
        >
          <Loader2 className="h-6 w-6 animate-spin text-[#C86D51]" />
          <p className="text-sm font-medium text-[#6E584C]">
            Carregando catálogo para conferência...
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {/* Bloco 1: Seleção de Setores + Busca / Código de Barras (Câmera ou Leitor com Enter) */}
          <div className="min-w-0 space-y-3 overflow-hidden rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] p-3 shadow-vitra sm:p-4">
            {/* Busca por nome ou código + botão Câmera */}
            <form
              onSubmit={handleSubmitBuscaCodigo}
              className="flex min-w-0 flex-col gap-2 sm:flex-row"
            >
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E584C]" />
                <input
                  ref={inputBuscaCodigoRef}
                  type="text"
                  value={termoBuscaOuCodigo}
                  onChange={(e) => setTermoBuscaOuCodigo(e.target.value)}
                  data-testid="cnt-busca-codigo-input"
                  placeholder="Buscar nome ou ler código de barras (Enter)..."
                  aria-label="Buscar produto ou código de barras para conferência"
                  className="h-12 min-h-[48px] w-full min-w-0 rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] pl-10 pr-9 text-sm font-medium text-[#2C1E18] placeholder:text-[#8E786B] focus:border-[#4A3228] focus:bg-[#FBF6EF] focus:outline-none"
                />
                {termoBuscaOuCodigo && (
                  <button
                    type="button"
                    onClick={() => setTermoBuscaOuCodigo('')}
                    aria-label="Limpar busca"
                    className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#6E584C] hover:bg-[#EDE0D1]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setScannerAberto(true)}
                data-testid="abrir-scanner-btn"
                className="inline-flex min-h-[48px] max-w-full shrink-0 touch-manipulation items-center justify-center gap-2 rounded-xl bg-[#C86D51] px-4 py-2.5 text-center text-xs font-bold text-[#FAF4EC] shadow-vitra transition-colors hover:bg-[#B35A3E]"
              >
                <ScanLine className="h-4 w-4 shrink-0" />
                <span className="break-words whitespace-normal">
                  Escanear código (Câmera)
                </span>
              </button>
            </form>

            {mostrarCardCodigoNovo && (
              <div
                role="alert"
                data-testid="cnt-produto-nao-encontrado"
                className="space-y-2.5 rounded-xl border-2 border-[#C86D51] bg-[#FBF0D9] p-3.5"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#9A3F24]" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#2C1E18]">
                      Produto não encontrado no catálogo.
                    </p>
                    <p
                      data-testid="cnt-codigo-lido"
                      className="break-all text-xs font-semibold tabular-nums text-[#6E584C]"
                    >
                      Código lido: {resultadoBuscaCodigo.codigoExtraido}
                    </p>
                  </div>
                </div>
                {podeCadastrarProduto ? (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#4A3228]">
                      Deseja adicionar este produto agora?
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        data-testid="cnt-cadastrar-produto-btn"
                        onClick={() => {
                          setCodigoParaCadastro(
                            resultadoBuscaCodigo.codigoExtraido
                          );
                          setModalCadastroAberto(true);
                        }}
                        className="inline-flex min-h-[44px] min-w-[44px] touch-manipulation items-center justify-center rounded-xl bg-[#C86D51] px-4 py-2 text-xs font-bold text-[#FAF4EC] shadow-vitra hover:bg-[#B35A3E]"
                      >
                        + Cadastrar produto
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTermoBuscaOuCodigo('');
                          setCodigoConfirmadoLeitura(null);
                        }}
                        className="inline-flex min-h-[44px] min-w-[44px] touch-manipulation items-center justify-center rounded-xl border border-[#DFD2C2] bg-[#FBF6EF] px-4 py-2 text-xs font-semibold text-[#4A3228] hover:bg-[#EDE0D1]"
                      >
                        Limpar
                      </button>
                    </div>
                  </div>
                ) : (
                  <p
                    data-testid="cnt-orientacao-balcao"
                    className="text-xs font-semibold text-[#4A3228]"
                  >
                    Peça à Gestão para cadastrar este código no catálogo.
                  </p>
                )}
              </div>
            )}

            {codigoNaoEncontrado && !mostrarCardCodigoNovo && (
              <div
                role="alert"
                data-testid="cnt-codigo-nao-encontrado"
                className="flex items-center gap-2 rounded-xl border border-[#B53A22]/40 bg-[#FCE8E4] px-3.5 py-2.5 text-xs font-semibold text-[#9A2F1B]"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#B53A22]" />
                <span className="min-w-0 break-words">
                  Código {resultadoBuscaCodigo.codigoExtraido} não encontrado no
                  catálogo.
                </span>
              </div>
            )}

            {avisoFiltroSetor && (
              <div
                role="status"
                data-testid="cnt-aviso-filtro-setor"
                className="flex items-center gap-2 rounded-xl border border-[#C86D51]/40 bg-[#FBF0D9] px-3.5 py-2.5 text-xs font-semibold text-[#8A3E07]"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span className="min-w-0 break-words">{avisoFiltroSetor}</span>
              </div>
            )}

            {resultadoBuscaCodigo.alertaCodigo99 && (
              <div
                role="alert"
                data-testid="cnt-alerta-cod99"
                className="flex items-center gap-2 rounded-xl border border-[#B53A22]/40 bg-[#FCE8E4] px-3.5 py-2.5 text-xs font-semibold text-[#9A2F1B]"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#B53A22]" />
                <span>
                  Código 99 não permitido. Escaneie ou busque o produto
                  específico.
                </span>
              </div>
            )}

            {/* Seleção de 1 ou mais Setores com perfil de giro */}
            <div className="space-y-2 border-t border-[#E6DACB] pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#4A3228]">
                  Setores nesta conferência ({produtosDosSetores.length}{' '}
                  {produtosDosSetores.length === 1 ? 'item' : 'itens'}):
                </span>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSetoresSelecionados([])}
                    data-testid="cnt-setores-todos-btn"
                    className={`min-h-[34px] rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      todosSetoresAtivos
                        ? 'bg-[#4A3228] text-[#FAF4EC]'
                        : 'border border-[#DFD2C2] bg-[#F5ECE2] text-[#4A3228] hover:bg-[#EDE0D1]'
                    }`}
                  >
                    Todos os setores
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSetoresSelecionados(obterSetoresGiroDiario())
                    }
                    data-testid="cnt-setores-diario-btn"
                    className="min-h-[34px] rounded-lg border border-[#C86D51]/35 bg-[#FBF0D9]/65 px-2.5 py-1 text-[11px] font-semibold text-[#8A3E07] transition-colors hover:bg-[#F6E3BC]"
                  >
                    Giro diário
                  </button>
                  <button
                    type="button"
                    onClick={() => setSetoresSelecionados(setoresTerceirizados)}
                    data-testid="cnt-setores-terceirizados-btn"
                    className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      apenasTerceirizadosAtivo
                        ? 'border-[#9A3F24] bg-[#C86D51] text-[#FAF4EC]'
                        : 'border-[#C86D51]/35 bg-[#F5ECE2] text-[#9A3F24] hover:bg-[#EDE0D1]'
                    }`}
                  >
                    Terceirizados
                  </button>
                </div>
              </div>

              <div
                role="group"
                aria-label="Selecionar um ou mais setores para conferência"
                data-testid="cnt-setores-selector"
                className="flex flex-wrap gap-1.5"
              >
                {CATALOGO_SETORES_VITRINE.map((setor) => {
                  const selecionado =
                    todosSetoresAtivos ||
                    setoresSelecionados.includes(setor.id);
                  const qtdSetor = estado.produtos.filter(
                    (p) => p.categoria === setor.id
                  ).length;
                  const tagGiro = setor.giroDiario
                    ? 'diário'
                    : setor.id === 'confeitaria'
                    ? '~5d'
                    : 'revenda';

                  return (
                    <button
                      key={setor.id}
                      type="button"
                      aria-pressed={selecionado}
                      data-testid={`cnt-chip-setor-${setor.id}`}
                      onClick={() =>
                        setSetoresSelecionados((atuais) =>
                          alternarSelecaoSetorConferencia(atuais, setor.id)
                        )
                      }
                      className={`inline-flex min-h-[40px] max-w-full min-w-0 touch-manipulation flex-wrap items-center gap-1.5 rounded-xl border px-3 py-1.5 text-left text-xs font-semibold transition-colors ${
                        selecionado
                          ? 'border-[#3D281E] bg-[#4A3228] text-[#FAF4EC]'
                          : 'border-[#DFD2C2] bg-[#F5ECE2] text-[#6E584C] hover:bg-[#EDE0D1] hover:text-[#2C1E18]'
                      }`}
                    >
                      <span className="min-w-0 break-words">{setor.rotuloCurto}</span>
                      <span
                        className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                          selecionado
                            ? 'bg-[#C86D51] text-[#FAF4EC]'
                            : 'bg-[#E8DCCE] text-[#4A3228]'
                        }`}
                      >
                        {qtdSetor} · {tagGiro}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Item Escaneado / Selecionado em Destaque para ajuste rápido */}
          {produtoDestaque && (
            <div
              data-testid={`cnt-spotlight-${produtoDestaque.id}`}
              className="min-w-0 space-y-3 overflow-hidden rounded-2xl border-2 border-[#C86D51] bg-[#FBF6EF] p-3.5 shadow-vitra sm:p-4"
            >
              {(() => {
                const rawSpot =
                  contagens[produtoDestaque.id] ??
                  String(produtoDestaque.quantidadeAtual);
                const valSpot = validarQuantidadeContagemVitrine(rawSpot);
                const qtdSpot =
                  valSpot.valido && valSpot.quantidade !== null
                    ? valSpot.quantidade
                    : produtoDestaque.quantidadeAtual;
                const ajusteSpot = calcularAjusteAutomaticoConferencia(
                  produtoDestaque.quantidadeAtual,
                  qtdSpot,
                  produtoDestaque.unidade
                );
                const eqBandejaSpot =
                  formatarEquivalenciaBandejaPaes(produtoDestaque);
                const bloqueadoSpot =
                  salvandoContagemLote ||
                  salvandoItemIndividualId === produtoDestaque.id ||
                  Boolean(produtosEmOperacao[produtoDestaque.id]);

                return (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C86D51]/15 text-[#9A3F24]">
                          <ProductIcon
                            icone={produtoDestaque.icone}
                            className="h-5 w-5"
                          />
                        </div>
                        <div className="min-w-0">
                          <span className="text-[11px] font-bold uppercase tracking-wide text-[#C86D51]">
                            Item em conferência rápida
                          </span>
                          <h2 className="break-words text-base font-bold text-[#2C1E18]">
                            {produtoDestaque.nome}
                          </h2>
                          <p className="text-xs tabular-nums text-[#6E584C]">
                            {ROTULO_CURTO_SETOR_VITRINE[produtoDestaque.categoria]}{' '}
                            · Saldo atual:{' '}
                            <strong className="text-[#2C1E18]">
                              {produtoDestaque.quantidadeAtual}
                              {sufixoUnidade(produtoDestaque)}
                            </strong>
                            {eqBandejaSpot ? ` (${eqBandejaSpot})` : ''}
                          </p>
                          <p
                            data-testid={`cnt-spotlight-meta-${produtoDestaque.id}`}
                            className="text-xs tabular-nums text-[#6E584C]"
                          >
                            Mínimo:{' '}
                            <strong className="text-[#2C1E18]">
                              {produtoDestaque.estoqueMinimo}
                              {sufixoUnidade(produtoDestaque)}
                            </strong>{' '}
                            · Meta:{' '}
                            <strong className="text-[#2C1E18]">
                              {produtoDestaque.estoqueIdeal}
                              {sufixoUnidade(produtoDestaque)}
                            </strong>
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setProdutoDestaqueId(null)}
                        aria-label="Fechar destaque do item"
                        className="flex min-h-[44px] min-w-[44px] shrink-0 touch-manipulation items-center justify-center rounded-xl text-[#6E584C] hover:bg-[#EDE0D1]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
                      <div className="min-w-0 flex-1">
                        <label
                          htmlFor={`cnt-spotlight-input-${produtoDestaque.id}`}
                          className="mb-1 block text-xs font-semibold text-[#4A3228]"
                        >
                          Quantidade física contada
                          {sufixoUnidade(produtoDestaque) ? ` (${sufixoUnidade(produtoDestaque).trim()})` : ''}{' '}
                          · máx. {LIMITE_MAXIMO_QUANTIDADE_VITRINE}
                        </label>
                        <input
                          ref={inputDestaqueRef}
                          id={`cnt-spotlight-input-${produtoDestaque.id}`}
                          data-testid={`cnt-spotlight-input-${produtoDestaque.id}`}
                          type="number"
                          onKeyDown={(e) => {
                            bloquearTeclasNaoInteiras(e);
                            if (
                              e.key === 'Enter' &&
                              !bloqueadoSpot &&
                              valSpot.valido
                            ) {
                              e.preventDefault();
                              void handleConfirmarItemIndividual(
                                produtoDestaque.id
                              );
                            }
                          }}
                          inputMode="numeric"
                          pattern="[0-9]*"
                          min={0}
                          max={LIMITE_MAXIMO_QUANTIDADE_VITRINE}
                          maxLength={MAX_DIGITOS_QUANTIDADE_VITRINE}
                          step={1}
                          disabled={bloqueadoSpot}
                          value={rawSpot}
                          onChange={(e) =>
                            setContagens((prev) => ({
                              ...prev,
                              [produtoDestaque.id]: limitarTresDigitosInteiros(
                                e.target.value
                              ),
                            }))
                          }
                          className="h-12 min-h-[48px] w-full rounded-xl border border-[#4A3228] bg-[#F5ECE2] px-3.5 text-lg font-extrabold tabular-nums text-[#2C1E18] focus:bg-[#FBF6EF] focus:outline-none"
                        />
                        {avisosSaldoMudou[produtoDestaque.id] !== undefined && (
                          <p className="mt-1 text-xs font-semibold text-[#A15C27]">
                            Saldo mudou em outro aparelho: agora {avisosSaldoMudou[produtoDestaque.id]}
                          </p>
                        )}
                      </div>

                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <span
                          data-testid={`cnt-spotlight-ajuste-${produtoDestaque.id}`}
                          className={`inline-flex min-h-[48px] max-w-full min-w-0 items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold tabular-nums ${
                            ajusteSpot.tipoAjuste === 'entrada'
                              ? 'border border-[#4E7A58]/35 bg-[#E7F2EA] text-[#2A4C32]'
                              : ajusteSpot.tipoAjuste === 'saida'
                              ? 'border border-[#B53A22]/35 bg-[#FCE8E4] text-[#9A2F1B]'
                              : 'border border-[#DFD2C2] bg-[#F5ECE2] text-[#6E584C]'
                          }`}
                        >
                          {ajusteSpot.tipoAjuste === 'entrada' && (
                            <ArrowUpRight className="h-4 w-4 shrink-0" />
                          )}
                          {ajusteSpot.tipoAjuste === 'saida' && (
                            <ArrowDownRight className="h-4 w-4 shrink-0" />
                          )}
                          <span className="min-w-0 break-words whitespace-normal">
                            {ajusteSpot.rotuloCurto}
                          </span>
                        </span>

                        <button
                          type="button"
                          disabled={bloqueadoSpot || !valSpot.valido}
                          onClick={() =>
                            void handleConfirmarItemIndividual(
                              produtoDestaque.id
                            )
                          }
                          data-testid={`confirmar-item-individual-btn-${produtoDestaque.id}`}
                          className="inline-flex min-h-[48px] max-w-full min-w-0 flex-1 touch-manipulation items-center justify-center gap-1.5 rounded-xl bg-[#4A3228] px-4 py-2 text-center text-xs font-bold text-[#FAF4EC] transition-colors hover:bg-[#3D281E] disabled:opacity-50 sm:flex-initial"
                        >
                          {bloqueadoSpot ? (
                            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                          ) : (
                            <Check className="h-4 w-4 shrink-0" />
                          )}
                          <span className="break-words whitespace-normal">
                            Confirmar ajuste
                          </span>
                        </button>
                      </div>
                    </div>

                    {rawSpot.trim() !== '' && !valSpot.valido && (
                      <p
                        role="alert"
                        className="text-xs font-semibold text-[#9A2F1B]"
                      >
                        {valSpot.erro}
                      </p>
                    )}
                  </>
                );
              })()}
            </div>
          )}

          {/* Formulário principal de Conferência em Lista por Setor */}
          <form
            onSubmit={(e) => void handleSalvar(e)}
            data-testid="contagem-form"
            className="w-full max-w-full min-w-0 space-y-3.5"
          >
            {/* Metadados da contagem: Descrição opcional + Data + Momento */}
            <div className="grid w-full grid-cols-1 gap-3 rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] p-3.5 shadow-vitra sm:grid-cols-3 sm:p-4">
              <div className="min-w-0 sm:col-span-1">
                <label
                  htmlFor="cnt-descricao"
                  className="mb-1 block text-xs font-semibold text-[#4A3228]"
                >
                  Descrição (opcional)
                </label>
                <input
                  ref={inputDescricaoRef}
                  id="cnt-descricao"
                  data-testid="cnt-descricao-input"
                  type="text"
                  maxLength={80}
                  disabled={salvandoContagemLote}
                  value={descricaoContagem}
                  onChange={(e) => setDescricaoContagem(e.target.value)}
                  placeholder="Ex.: Conferência salgados manhã"
                  className="block h-11 min-h-[44px] w-full rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3 text-sm font-medium text-[#2C1E18] placeholder:text-[#8E786B] focus:border-[#4A3228] focus:bg-[#FBF6EF] focus:outline-none disabled:opacity-60"
                />
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="cnt-data"
                  className="mb-1 block text-xs font-semibold text-[#4A3228]"
                >
                  Data da conferência
                </label>
                <input
                  id="cnt-data"
                  type="date"
                  required
                  max={hojeIso}
                  disabled={salvandoContagemLote}
                  value={dataReferencia}
                  onChange={(e) => setDataReferencia(e.target.value)}
                  className="block h-11 min-h-[44px] w-full appearance-none rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3 text-sm font-semibold tabular-nums text-[#2C1E18] focus:border-[#4A3228] focus:bg-[#FBF6EF] focus:outline-none disabled:opacity-60"
                />
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="cnt-turno"
                  className="mb-1 block text-xs font-semibold text-[#4A3228]"
                >
                  Turno / Momento
                </label>
                <div className="relative">
                  <select
                    id="cnt-turno"
                    data-testid="cnt-turno-select"
                    disabled={salvandoContagemLote}
                    value={turno}
                    onChange={(e) => setTurno(e.target.value as TurnoContagem)}
                    className="block h-11 min-h-[44px] w-full appearance-none rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] pl-3 pr-9 text-sm font-medium text-[#2C1E18] focus:border-[#4A3228] focus:bg-[#FBF6EF] focus:outline-none disabled:opacity-60"
                  >
                    <option value="manha">Manhã</option>
                    <option value="tarde">Tarde</option>
                  </select>
                  <ChevronDown
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E584C]"
                  />
                </div>
              </div>
            </div>

            {/* Lista resumida de conferência agrupada por Setor */}
            {gruposConferenciaPorSetor.length === 0 ? (
              <div className="rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] p-6 text-center shadow-vitra">
                <p className="text-sm font-medium text-[#6E584C]">
                  Nenhum produto encontrado nos setores selecionados.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {gruposConferenciaPorSetor.map(({ setor, itens }) => (
                  <div
                    key={setor.id}
                    data-testid={`cnt-grupo-setor-${setor.id}`}
                    className="overflow-hidden rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] shadow-vitra"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6DACB] bg-[#F6EFE6] px-3.5 py-2.5 sm:px-4">
                      <div className="flex items-center gap-2">
                        <h2 className="text-xs font-bold uppercase tracking-wide text-[#2C1E18] sm:text-sm">
                          {setor.rotuloCurto}
                        </h2>
                        <span className="rounded-full bg-[#EDE0D1] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#4A3228]">
                          {itens.length}
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-[#6E584C]">
                        {setor.giroDescricao}
                      </span>
                    </div>

                    <ul className="divide-y divide-[#E6DACB]">
                      {itens.map((produto) => {
                        const rawVal =
                          contagens[produto.id] ??
                          String(produto.quantidadeAtual);
                        const validacaoInput =
                          validarQuantidadeContagemVitrine(rawVal);
                        const inputForaDoLimite =
                          rawVal.trim() !== '' && !validacaoInput.valido;
                        const qtdSegura =
                          validacaoInput.valido &&
                          validacaoInput.quantidade !== null
                            ? validacaoInput.quantidade
                            : produto.quantidadeAtual;

                        const ajuste = calcularAjusteAutomaticoConferencia(
                          produto.quantidadeAtual,
                          qtdSegura,
                          produto.unidade
                        );
                        const eqBandeja = formatarEquivalenciaBandejaPaes({
                          ...produto,
                          quantidadeAtual: qtdSegura,
                        });
                        const indicadorTempo =
                          obterIndicadorValidadeTempoProduto(produto);

                        return (
                          <li
                            key={produto.id}
                            data-testid={`contagem-row-${produto.id}`}
                            className={`flex min-w-0 flex-col gap-2 overflow-hidden px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4 ${
                              inputForaDoLimite
                                ? 'bg-[#FCE8E4]/65'
                                : ajuste.tipoAjuste !== 'sem_alteracao'
                                ? 'bg-[#F5ECE2]/55'
                                : ''
                            }`}
                          >
                            <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:items-center">
                              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EDE0D1] text-[#4A3228] sm:mt-0">
                                <ProductIcon
                                  icone={produto.icone}
                                  className="h-5 w-5"
                                />
                              </div>

                              <div className="min-w-0 flex-1">
                                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                  <label
                                    htmlFor={`cnt-input-${produto.id}`}
                                    className="min-w-0 cursor-pointer break-words whitespace-normal text-sm font-bold leading-snug text-[#2C1E18]"
                                  >
                                    {produto.nome}
                                  </label>
                                  {produto.codigoPdv && (
                                    <span className="max-w-full break-all rounded bg-[#EDE0D1] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[#6E584C]">
                                      #{produto.codigoPdv}
                                    </span>
                                  )}
                                  {indicadorTempo.exigeConferenciaFrescor && (
                                    <span className="max-w-full break-words whitespace-normal rounded bg-[#FBF0D9] px-1.5 py-0.5 text-[10px] font-semibold text-[#8A3E07]">
                                      Revisar turno
                                    </span>
                                  )}
                                </div>

                                <p className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-xs tabular-nums text-[#6E584C]">
                                  <span className="min-w-0 break-words">
                                    Saldo anterior:{' '}
                                    <strong className="font-semibold text-[#2C1E18]">
                                      {produto.quantidadeAtual} {produto.unidade}
                                    </strong>
                                  </span>
                                  {eqBandeja && (
                                    <span
                                      data-testid={`cnt-equivalencia-paes-${produto.id}`}
                                      className="max-w-full break-words whitespace-normal rounded-md border border-[#C86D51]/30 bg-[#F5ECE2] px-1.5 py-0.5 text-[11px] font-semibold text-[#4A3228]"
                                    >
                                      {eqBandeja}
                                    </span>
                                  )}
                                </p>
                              </div>
                            </div>

                            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 sm:shrink-0 sm:flex-nowrap sm:justify-end">
                              {/* Indicador de ajuste automático (Entrada ou Saída) */}
                              <span
                                data-testid={`cnt-ajuste-${produto.id}`}
                                className={`inline-flex max-w-full min-w-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold tabular-nums ${
                                  ajuste.tipoAjuste === 'entrada'
                                    ? 'bg-[#E7F2EA] text-[#2A4C32]'
                                    : ajuste.tipoAjuste === 'saida'
                                    ? 'bg-[#FCE8E4] text-[#9A2F1B]'
                                    : 'bg-[#F5ECE2] text-[#6E584C]'
                                }`}
                              >
                                {ajuste.tipoAjuste === 'entrada' && (
                                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                                )}
                                {ajuste.tipoAjuste === 'saida' && (
                                  <ArrowDownRight className="h-3.5 w-3.5 shrink-0" />
                                )}
                                <span className="min-w-0 break-words whitespace-normal">
                                  {ajuste.rotuloCurto}
                                </span>
                              </span>

                              <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:ml-0">
                                <input
                                  id={`cnt-input-${produto.id}`}
                                  data-testid={`cnt-input-${produto.id}`}
                                  type="number"
                                  onKeyDown={bloquearTeclasNaoInteiras}
                                  inputMode="numeric"
                                  pattern="[0-9]*"
                                  min={0}
                                  max={LIMITE_MAXIMO_QUANTIDADE_VITRINE}
                                  maxLength={MAX_DIGITOS_QUANTIDADE_VITRINE}
                                  step={1}
                                  aria-invalid={inputForaDoLimite}
                                  disabled={salvandoContagemLote}
                                  value={rawVal}
                                  onFocus={() => {
                                    produtoEmFocoRef.current = produto.id;
                                  }}
                                  onBlur={(e) => {
                                    if (
                                      produtoEmFocoRef.current === produto.id
                                    ) {
                                      produtoEmFocoRef.current = null;
                                    }
                                    if (e.target.value.trim() === '') {
                                      setContagens((prev) => ({
                                        ...prev,
                                        [produto.id]: String(
                                          produto.quantidadeAtual
                                        ),
                                      }));
                                    }
                                  }}
                                  onChange={(e) => {
                                    if (erroValidacaoContagem) {
                                      setErroValidacaoContagem(null);
                                    }
                                    setContagens((prev) => ({
                                      ...prev,
                                      [produto.id]: limitarTresDigitosInteiros(
                                        e.target.value
                                      ),
                                    }));
                                  }}
                                  className={`h-11 min-h-[44px] w-20 shrink-0 appearance-none rounded-xl border px-2 text-center text-base font-extrabold tabular-nums text-[#2C1E18] focus:outline-none disabled:opacity-60 ${
                                    inputForaDoLimite
                                      ? 'border-[#B53A22] bg-[#FCE8E4] text-[#7F2312]'
                                      : 'border-[#DFD2C2] bg-[#F5ECE2] focus:border-[#4A3228] focus:bg-[#FBF6EF]'
                                  }`}
                                />
                                <span className="min-w-[1.75rem] shrink-0 text-xs font-semibold text-[#6E584C]">
                                  {produto.unidade}
                                </span>
                              </div>
                              {avisosSaldoMudou[produto.id] !== undefined && (
                                <p className="mt-1 text-xs font-semibold text-[#A15C27]">
                                  Saldo mudou em outro aparelho: agora {avisosSaldoMudou[produto.id]}
                                </p>
                              )}
                            </div>

                            {inputForaDoLimite && (
                              <p
                                role="alert"
                                data-testid={`cnt-erro-${produto.id}`}
                                className="w-full text-right text-[11px] font-semibold text-[#9A2F1B]"
                              >
                                {validacaoInput.acimaDoMaximo
                                  ? `Máximo permitido: ${LIMITE_MAXIMO_QUANTIDADE_VITRINE} ${produto.unidade}.`
                                  : validacaoInput.erro}
                              </p>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}

            {(possuiContagemForaDoLimite || erroValidacaoContagem) && (
              <div
                role="alert"
                data-testid="contagem-limite-alerta"
                className="flex items-center gap-2 rounded-2xl border border-[#B53A22]/40 bg-[#FCE8E4] px-4 py-3 text-xs font-semibold text-[#9A2F1B]"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#B53A22]" />
                <span className="min-w-0 break-words">
                  {erroValidacaoContagem ??
                    `Valor fora do limite permitido (0 a ${LIMITE_MAXIMO_QUANTIDADE_VITRINE}) em: ${produtosComErroLimite.join(
                      ', '
                    )}.`}
                </span>
              </div>
            )}

            {/* Resumo prévio dos ajustes automáticos + botão de confirmação */}
            <div className="space-y-2.5 rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] p-3.5 shadow-vitra sm:p-4">
              <div
                data-testid="cnt-resumo-ajustes-previstos"
                className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold tabular-nums text-[#4A3228]"
              >
                <span>
                  Itens na conferência:{' '}
                  <strong>{resumoAjustesPrevistos.totalConferidos}</strong>
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-[#E7F2EA] px-2 py-1 text-[#2A4C32]">
                    Entradas: {resumoAjustesPrevistos.itensComEntrada} (+
                    {resumoAjustesPrevistos.unidadesEntrada})
                  </span>
                  <span className="rounded-lg bg-[#FCE8E4] px-2 py-1 text-[#9A2F1B]">
                    Saídas: {resumoAjustesPrevistos.itensComSaida} (-
                    {resumoAjustesPrevistos.unidadesSaida})
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={
                  salvandoContagemLote ||
                  produtosDosSetores.length === 0 ||
                  possuiContagemForaDoLimite
                }
                data-testid="salvar-contagem-btn"
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#4A3228] px-4 py-3.5 text-center text-sm font-bold text-[#FAF4EC] shadow-vitra transition-colors hover:bg-[#3D281E] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {salvandoContagemLote ? (
                  <>
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                    <span>Aplicando ajustes no estoque...</span>
                  </>
                ) : (
                  <>
                    <ClipboardCheck className="h-4 w-4 shrink-0" />
                    <span>Confirmar Balanço e Aplicar Ajustes</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {ultimaContagem && (
        <div
          data-testid="contagem-resumo"
          className="flex w-full items-start gap-2.5 overflow-hidden rounded-2xl border border-[#4E7A58]/40 bg-[#E7F2EA] p-4 text-xs font-semibold text-[#2A4C32] shadow-vitra"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="break-words tabular-nums">
              Balanço registrado no turno da{' '}
              <strong data-testid="contagem-resumo-turno">
                {LABEL_TURNO[ultimaContagem.turno]}
              </strong>{' '}
              às{' '}
              <strong data-testid="contagem-resumo-horario">
                {ultimaContagem.horarioConclusao ??
                  formatarHoraBr(ultimaContagem.registradoEm)}
              </strong>{' '}
              (
              <span data-testid="contagem-resumo-data">
                {formatarDataContagemConfirmacaoBr(
                  ultimaContagem.dataReferencia,
                  ultimaContagem.registradoEm
                )}
              </span>
              ) · {ultimaContagem.responsavel}
              {ultimaContagem.descricao ? ` · "${ultimaContagem.descricao}"` : ''}
              {' · '}
              {ultimaContagem.itens.length}{' '}
              {ultimaContagem.itens.length === 1
                ? 'item conferido'
                : 'itens conferidos'}
              .
            </p>
            <p className="break-words font-normal leading-relaxed tabular-nums text-[#3B6244]">
              {ultimaContagem.itens
                .map((item) => {
                  const dif = item.divergenciaUnidades;
                  const sufixo =
                    dif > 0
                      ? ` (Entrada +${dif})`
                      : dif < 0
                      ? ` (Saída ${dif})`
                      : '';
                  return `${item.produtoNome}: ${item.contagemFisica} ${item.unidade}${sufixo}`;
                })
                .join(' · ')}
            </p>
          </div>
        </div>
      )}

      {/* Histórico Consolidado de Conferências (Lista alinhada em colunas no celular) */}
      <div
        data-testid="ultimas-contagens-section"
        className="w-full min-w-0 overflow-hidden rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] p-3 shadow-vitra sm:p-5"
      >
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <History className="h-4 w-4 shrink-0 text-[#C86D51]" />
            <h2 className="min-w-0 break-words text-base font-bold tabular-nums text-[#2C1E18]">
              Histórico de Balanços ({conferenciasFiltradas.length})
            </h2>
          </div>

          <span
            data-testid="ultimas-contagens-periodo-resumo"
            className="min-w-0 break-words text-xs font-medium tabular-nums text-[#6E584C]"
          >
            {ROTULO_FILTRO_PERIODO[filtroPeriodo]} · {diasConsolidados.length}{' '}
            {diasConsolidados.length === 1 ? 'dia' : 'dias'}
          </span>
        </div>

        {/* Barra compacta de filtros de período mantendo acessibilidade e alvos de toque */}
        <div
          role="group"
          aria-label="Filtrar histórico de contagens por período"
          data-testid="filtros-periodo-contagens"
          className="mt-2.5 grid min-w-0 grid-cols-2 gap-1.5 rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] p-1 min-[420px]:grid-cols-4 min-[420px]:gap-1"
        >
          {OPCOES_FILTRO_PERIODO.map((opcao) => {
            const ativo = filtroPeriodo === opcao.id;
            const qtdPeriodo = contagensPorPeriodo[opcao.id];
            return (
              <button
                key={opcao.id}
                type="button"
                aria-pressed={ativo}
                aria-label={`${opcao.rotulo} (${qtdPeriodo})`}
                data-testid={`filtro-periodo-${opcao.id}`}
                onClick={() => setFiltroPeriodo(opcao.id)}
                className={`inline-flex min-h-[44px] min-w-0 touch-manipulation items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-center text-xs font-semibold tabular-nums transition-colors sm:px-2.5 ${
                  ativo
                    ? 'bg-[#4A3228] text-[#FAF4EC] shadow-vitra'
                    : 'text-[#4A3228] hover:bg-[#EDE0D1]'
                }`}
              >
                <span className="min-w-0 break-words whitespace-normal leading-tight sm:hidden">
                  {opcao.rotuloCurto}
                </span>
                <span className="hidden min-w-0 break-words whitespace-normal leading-tight sm:inline">
                  {opcao.rotulo}
                </span>
                <span
                  className={`inline-flex min-w-[20px] shrink-0 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums sm:text-[11px] ${
                    ativo
                      ? 'bg-[#C86D51] text-[#FAF4EC]'
                      : 'bg-[#DFD2C2]/80 text-[#4A3228]'
                  }`}
                >
                  {qtdPeriodo}
                </span>
              </button>
            );
          })}
        </div>

        {carregandoVitrine && ultimasConferencias.length === 0 ? (
          <div
            role="status"
            aria-live="polite"
            className="mt-3 flex items-center gap-2 text-xs font-medium text-[#6E584C]"
          >
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#C86D51]" />
            <span>Sincronizando histórico...</span>
          </div>
        ) : diasConsolidados.length === 0 ? (
          <p className="mt-3 break-words text-xs text-[#6E584C]">
            {ultimasConferencias.length === 0
              ? 'Nenhuma conferência registrada no banco ainda.'
              : `Nenhuma conferência encontrada em "${ROTULO_FILTRO_PERIODO[filtroPeriodo]}".`}
          </p>
        ) : (
          <div className="mt-3.5 min-w-0 space-y-3.5">
            {diasConsolidados.map((dia) => {
              const fluxoAberto = Boolean(diasFluxoAberto[dia.dataIso]);
              const turnosComRegistro = dia.turnos.filter(
                (t) => t.possuiRegistros
              ).length;

              return (
                <article
                  key={dia.dataIso}
                  data-testid={`grupo-data-${dia.dataIso}`}
                  className="min-w-0 space-y-3 overflow-hidden rounded-2xl border border-[#E2D5C6] bg-[#F6EFE6]/80 p-3 sm:p-4"
                >
                  <div className="flex min-w-0 flex-col gap-2 border-b border-[#DFD2C2]/75 pb-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <h3
                        data-testid={`titulo-dia-${dia.dataIso}`}
                        className="break-words text-sm font-bold tabular-nums text-[#2C1E18] sm:text-base"
                      >
                        {dia.rotuloData}
                      </h3>
                      <p className="break-words text-xs tabular-nums text-[#6E584C]">
                        {dia.totalCheckpoints}{' '}
                        {dia.totalCheckpoints === 1
                          ? 'conferência realizada'
                          : 'conferências realizadas'}{' '}
                        · Última às {dia.ultimoHorario}
                      </p>
                    </div>

                    <div
                      data-testid={`responsaveis-dia-${dia.dataIso}`}
                      className="flex min-w-0 flex-wrap items-center gap-1.5"
                    >
                      {dia.responsaveis.map((resp) => (
                        <span
                          key={resp.rotulo}
                          className={`inline-flex max-w-full min-w-0 items-center break-words whitespace-normal rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-snug ${
                            resp.tomPerfil === 'balcao'
                              ? 'border-[#4E7A58]/30 bg-[#E7F2EA] text-[#2A4C32]'
                              : 'border-[#D5C3B0] bg-[#EDE0D1] text-[#4A3228]'
                          }`}
                        >
                          {resp.rotulo}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Resumo do Dia em lista alinhada por colunas (Produto | Saldo final | Movimentação) */}
                  <div
                    data-testid={`resumo-dia-${dia.dataIso}`}
                    className="min-w-0 space-y-1.5 overflow-hidden"
                  >
                    <p className="break-words text-[11px] font-bold uppercase tracking-wide text-[#6E584C]">
                      Resumo do Dia
                    </p>

                    <div className="min-w-0 overflow-hidden rounded-xl border border-[#DFD2C2] bg-[#FBF6EF]">
                      <div className="vitra-tabela-cabecalho grid w-full min-w-0 grid-cols-[minmax(0,1fr)_3.75rem_5.25rem] items-center gap-1 overflow-hidden border-b border-[#E6DACB] bg-[#EFE5D8]/75 px-2 py-2 text-[10px] font-bold uppercase tracking-tight text-[#6E584C] min-[390px]:grid-cols-[minmax(0,1fr)_4rem_6rem] min-[390px]:gap-1.5 min-[390px]:px-2.5 sm:grid-cols-[minmax(0,1fr)_6.5rem_8.75rem] sm:gap-2 sm:px-3.5 sm:text-[11px] sm:tracking-wide">
                        <span className="min-w-0 break-words whitespace-normal leading-tight">
                          <span className="sm:hidden">Produto</span>
                          <span className="hidden sm:inline">Produto</span>
                        </span>
                        <span aria-label="Saldo final" className="text-right">
                          <span className="min-w-0 break-words whitespace-normal text-right leading-tight">
                            Saldo final
                          </span>
                        </span>
                        <span aria-label="Movimentação" className="text-right">
                          <span className="min-w-0 break-words whitespace-normal text-right leading-tight">
                            Movimentação
                          </span>
                        </span>
                      </div>

                      <ul className="min-w-0 overflow-hidden divide-y divide-[#E6DACB]">
                        {dia.resumoProdutos.map((item) => {
                          const mov = formatarMovimentacaoResumoDia(item);

                          return (
                            <li
                              key={item.produtoId}
                              data-testid={`linha-resumo-dia-${dia.dataIso}-${item.produtoId}`}
                              className={`grid min-w-0 grid-cols-[minmax(0,1fr)_3.75rem_5.25rem] items-center gap-1 overflow-hidden px-2 py-2.5 text-xs tabular-nums min-[390px]:grid-cols-[minmax(0,1fr)_4rem_6rem] min-[390px]:gap-1.5 min-[390px]:px-2.5 sm:grid-cols-[minmax(0,1fr)_6.5rem_8.75rem] sm:gap-2 sm:px-3.5 ${
                                item.zerado ? 'bg-[#FCE8E4]/45' : ''
                              }`}
                            >
                              <div className="flex min-w-0 flex-wrap items-center gap-1">
                                <span className="min-w-0 break-words whitespace-normal font-semibold leading-snug text-[#2C1E18]">
                                  {item.produtoNome}
                                </span>
                                {item.zerado && (
                                  <span className="max-w-full shrink-0 break-words whitespace-normal rounded bg-[#FCE8E4] px-1.5 py-0.5 text-[10px] font-bold leading-tight text-[#9A2F1B]">
                                    Zerado
                                  </span>
                                )}
                              </div>

                              <span
                                className={`min-w-0 break-words whitespace-normal text-right font-bold leading-snug tabular-nums ${
                                  item.zerado
                                    ? 'text-[#9A2F1B]'
                                    : 'text-[#2C1E18]'
                                }`}
                              >
                                {item.saldoFinal} {item.unidade}
                              </span>

                              <span className="flex min-w-0 flex-wrap items-center justify-end gap-x-1 gap-y-0.5 break-words whitespace-normal text-right font-semibold leading-snug tabular-nums">
                                {mov.entradaTexto && (
                                  <span className="min-w-0 break-words text-[#2A4C32]">
                                    {mov.entradaTexto}
                                    {!mov.saidaTexto ? ` ${item.unidade}` : ''}
                                  </span>
                                )}
                                {mov.entradaTexto && mov.saidaTexto && (
                                  <span
                                    aria-hidden="true"
                                    className="text-[#8E786B]"
                                  >
                                    /
                                  </span>
                                )}
                                {mov.saidaTexto && (
                                  <span className="min-w-0 break-words text-[#9A2F1B]">
                                    {mov.saidaTexto} {item.unidade}
                                  </span>
                                )}
                                {mov.neutroTexto && (
                                  <span className="min-w-0 break-words whitespace-normal text-[#6E584C]">
                                    {mov.neutroTexto}
                                  </span>
                                )}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  </div>

                  <div className="min-w-0 border-t border-[#DFD2C2]/75 pt-3">
                    <button
                      type="button"
                      aria-expanded={fluxoAberto}
                      aria-controls={`fluxos-turno-${dia.dataIso}`}
                      data-testid={`toggle-fluxos-${dia.dataIso}`}
                      onClick={() => alternarFluxoDoDia(dia.dataIso)}
                      className="flex min-h-[44px] w-full min-w-0 touch-manipulation items-center justify-between gap-2 overflow-hidden rounded-xl border border-[#DFD2C2] bg-[#FBF6EF] px-3 py-2 text-left text-xs font-semibold text-[#4A3228] transition-colors hover:bg-[#EDE0D1]"
                    >
                      <span className="min-w-0 flex-1 break-words whitespace-normal leading-snug">
                        Ver por turno — Manhã e Tarde ({turnosComRegistro} de{' '}
                        {dia.turnos.length})
                      </span>
                      <ChevronDown
                        aria-hidden="true"
                        className={`h-4 w-4 shrink-0 text-[#6E584C] transition-transform duration-200 ${
                          fluxoAberto ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {fluxoAberto && (
                      <div
                        id={`fluxos-turno-${dia.dataIso}`}
                        data-testid={`painel-fluxos-${dia.dataIso}`}
                        className="mt-2.5 min-w-0 space-y-2"
                      >
                        {dia.turnos.map((resumoTurno) => {
                          const chaveTurno = `${dia.dataIso}:${resumoTurno.turno}`;
                          const turnoExpandido =
                            turnosAbertos[chaveTurno] ?? true;

                          if (!resumoTurno.possuiRegistros) {
                            return (
                              <div
                                key={resumoTurno.turno}
                                data-testid={`fluxo-turno-vazio-${dia.dataIso}-${resumoTurno.turno}`}
                                className="flex min-h-[40px] min-w-0 flex-wrap items-center justify-between gap-2 overflow-hidden rounded-xl border border-[#DFD2C2]/70 bg-[#F5ECE2]/65 px-3 py-2 text-xs text-[#6E584C]"
                              >
                                <span className="min-w-0 break-words font-semibold text-[#4A3228]/80">
                                  Turno da {resumoTurno.rotuloTurno}
                                </span>
                                <span className="min-w-0 break-words text-[11px] tabular-nums">
                                  Sem contagem registrada
                                </span>
                              </div>
                            );
                          }

                          const horariosTurno = resumoTurno.registros
                            .map((r) => r.horario)
                            .join(', ');

                          return (
                            <div
                              key={resumoTurno.turno}
                              data-testid={`fluxo-turno-${dia.dataIso}-${resumoTurno.turno}`}
                              className="min-w-0 overflow-hidden rounded-xl border border-[#DFD2C2] bg-[#FBF6EF]"
                            >
                              <button
                                type="button"
                                aria-expanded={turnoExpandido}
                                aria-controls={`itens-turno-${dia.dataIso}-${resumoTurno.turno}`}
                                data-testid={`toggle-turno-${dia.dataIso}-${resumoTurno.turno}`}
                                onClick={() =>
                                  alternarTurnoDoDia(
                                    dia.dataIso,
                                    resumoTurno.turno
                                  )
                                }
                                className="flex min-h-[44px] w-full min-w-0 touch-manipulation items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-[#F5ECE2]"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                    <span className="min-w-0 break-words text-xs font-bold text-[#2C1E18]">
                                      Turno da {resumoTurno.rotuloTurno}
                                    </span>
                                    <span className="max-w-full shrink-0 rounded-full bg-[#EDE0D1] px-2 py-0.5 text-[10px] font-bold tabular-nums text-[#4A3228]">
                                      {resumoTurno.totalCheckpoints}{' '}
                                      {resumoTurno.totalCheckpoints === 1
                                        ? 'contagem'
                                        : 'contagens'}
                                    </span>
                                  </div>
                                  <span className="mt-0.5 block min-w-0 break-words whitespace-normal text-[11px] font-medium tabular-nums text-[#6E584C]">
                                    Horários: {horariosTurno} ·{' '}
                                    {resumoTurno.totalItensConferidos}{' '}
                                    {resumoTurno.totalItensConferidos === 1
                                      ? 'item no turno'
                                      : 'itens no turno'}
                                  </span>
                                </div>

                                <ChevronDown
                                  aria-hidden="true"
                                  className={`h-4 w-4 shrink-0 text-[#6E584C] transition-transform duration-200 ${
                                    turnoExpandido ? 'rotate-180' : ''
                                  }`}
                                />
                              </button>

                              {turnoExpandido && (
                                <div
                                  id={`itens-turno-${dia.dataIso}-${resumoTurno.turno}`}
                                  data-testid={`itens-turno-${dia.dataIso}-${resumoTurno.turno}`}
                                  className="min-w-0 space-y-2.5 border-t border-[#DFD2C2]/70 bg-[#F6EFE6]/60 p-2.5 sm:p-3"
                                >
                                  {resumoTurno.registros.map((reg) => (
                                    <div
                                      key={reg.id}
                                      data-testid={`contagem-turno-${dia.dataIso}-${resumoTurno.turno}-${reg.id}`}
                                      className="min-w-0 overflow-hidden rounded-xl border border-[#DFD2C2] bg-[#FBF6EF] shadow-xs"
                                    >
                                      {/* Cabeçalho de cada contagem realizada no turno: horário exato HH:mm, itens conferidos e perfil responsável */}
                                      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-[#E6DACB] bg-[#EFE5D8]/65 px-2.5 py-2 sm:px-3">
                                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                          <span
                                            data-testid={`horario-contagem-${reg.id}`}
                                            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#4A3228] px-2 py-0.5 text-xs font-bold tabular-nums text-[#FAF4EC]"
                                          >
                                            <Clock className="h-3 w-3 shrink-0 text-[#E39A81]" />
                                            <span>{reg.horario}</span>
                                          </span>
                                          <span className="min-w-0 break-words text-[11px] font-semibold tabular-nums text-[#4A3228]">
                                            {reg.totalItens}{' '}
                                            {reg.totalItens === 1
                                              ? 'item conferido'
                                              : 'itens conferidos'}
                                          </span>
                                          {reg.descricao && (
                                            <span className="min-w-0 break-words whitespace-normal text-[11px] font-medium text-[#6E584C]">
                                              · &ldquo;{reg.descricao}&rdquo;
                                            </span>
                                          )}
                                        </div>

                                        <span
                                          data-testid={`perfil-contagem-${reg.id}`}
                                          className={`inline-flex max-w-full min-w-0 items-center break-words whitespace-normal rounded-full border px-2.5 py-0.5 text-[10px] font-bold leading-snug ${
                                            reg.tomPerfil === 'balcao'
                                              ? 'border-[#4E7A58]/35 bg-[#E7F2EA] text-[#2A4C32]'
                                              : 'border-[#C86D51]/40 bg-[#F5ECE2] text-[#4A3228]'
                                          }`}
                                        >
                                          {reg.responsavelRotulo} ·{' '}
                                          {reg.responsavelPapelRotulo}
                                        </span>
                                      </div>

                                      <ul className="min-w-0 divide-y divide-[#E6DACB]">
                                        {reg.itens.map((item) => {
                                          const delta = item.variacao;
                                          const zerado =
                                            item.quantidadeDigitada === 0;
                                          const prodCat = estado.produtos.find(
                                            (p) => p.id === item.produtoId
                                          );
                                          const eqPaesItem = prodCat
                                            ? formatarEquivalenciaBandejaPaes({
                                                ...prodCat,
                                                quantidadeAtual:
                                                  item.quantidadeDigitada,
                                              })
                                            : null;

                                          return (
                                            <li
                                              key={`${reg.id}-${item.produtoId}`}
                                              data-testid={`linha-turno-${dia.dataIso}-${resumoTurno.turno}-${item.produtoId}`}
                                              className={`grid min-w-0 grid-cols-[minmax(0,1fr)_3.75rem_4.5rem] items-center gap-1.5 overflow-hidden px-2.5 py-2 text-xs tabular-nums min-[390px]:grid-cols-[minmax(0,1fr)_4.5rem_5.25rem] sm:grid-cols-[minmax(0,1fr)_5.5rem_6rem] sm:gap-2 sm:px-3 ${
                                                zerado ? 'bg-[#FCE8E4]/45' : ''
                                              }`}
                                            >
                                              <div className="min-w-0">
                                                <span className="block min-w-0 break-words whitespace-normal font-medium leading-snug text-[#2C1E18]">
                                                  {item.produtoNome}
                                                </span>
                                                {eqPaesItem && (
                                                  <span className="mt-0.5 block min-w-0 break-words whitespace-normal text-[10px] font-semibold leading-snug tabular-nums text-[#6E584C]">
                                                    {eqPaesItem}
                                                  </span>
                                                )}
                                              </div>
                                              <span
                                                className={`min-w-0 break-words whitespace-normal text-right font-bold leading-snug tabular-nums ${
                                                  zerado
                                                    ? 'text-[#9A2F1B]'
                                                    : 'text-[#2C1E18]'
                                                }`}
                                              >
                                                {item.quantidadeDigitada}{' '}
                                                {item.unidade}
                                              </span>
                                              <span
                                                className={`min-w-0 break-words whitespace-normal text-right font-semibold leading-snug tabular-nums ${
                                                  delta !== null && delta > 0
                                                    ? 'text-[#2A4C32]'
                                                    : delta !== null &&
                                                      delta < 0
                                                    ? 'text-[#9A2F1B]'
                                                    : 'text-[#6E584C]'
                                                }`}
                                              >
                                                {delta === null
                                                  ? '—'
                                                  : delta > 0
                                                  ? `+${delta} ${item.unidade}`
                                                  : delta < 0
                                                  ? `${delta} ${item.unidade}`
                                                  : `0 ${item.unidade}`}
                                              </span>
                                            </li>
                                          );
                                        })}
                                      </ul>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {podeCadastrarProduto && (
        <NovoProdutoModal
          key={modalCadastroAberto ? `novo-${codigoParaCadastro}` : 'fechado'}
          aberto={modalCadastroAberto}
          codigoBarrasInicial={codigoParaCadastro}
          onFechar={() => setModalCadastroAberto(false)}
          onCadastrar={handleCadastrarProdutoNovo}
        />
      )}

      <BarcodeScannerModal
        aberto={scannerAberto}
        titulo="Escanear item para conferência"
        onFechar={() => setScannerAberto(false)}
        onCodigoLido={handleCodigoEscaneado}
      />
    </section>
  );
}
