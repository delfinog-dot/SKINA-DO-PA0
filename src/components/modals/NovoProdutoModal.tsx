import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  ChevronDown,
  Loader2,
  PackagePlus,
  Pencil,
  ScanLine,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  useBakery,
  type NovoProdutoManualParams,
} from '../../context/BakeryContext.tsx';
import type {
  BasePesoReferenciaPaes,
  CategoriaProdutoVitrine,
  ItemVitrineView,
  ProdutoSkina,
  UnidadeVitrine,
} from '../../types/bakery.ts';
import type { OrigemProdutoDb } from '../../types/database.ts';
import {
  bloquearTeclasNaoInteiras,
  limitarTresDigitosInteiros,
  useDialogAcessivel,
} from '../../utils/a11yHooks.ts';
import {
  CATALOGO_SETORES_VITRINE,
  LIMITE_MAXIMO_QUANTIDADE_VITRINE,
  MAX_DIGITOS_QUANTIDADE_VITRINE,
  MENSAGEM_CAPACIDADE_BANDEJA_INVALIDA,
  MENSAGEM_LIMITE_MAXIMO_CONTAGEM,
  MENSAGEM_MINIMO_MENOR_QUE_META,
  MENSAGEM_PESO_REFERENCIA_INVALIDO,
  PADRAO_LOJA_CAPACIDADE_BANDEJA_PAES,
  PADRAO_LOJA_PESO_UNIDADE_PAES_KG,
  ROTULO_ORIGEM_PRODUTO,
  extrairCodigoLimpoDeLeitura,
  formatarEquivalenciaBandejaPaes,
  formatarPesoKgBr,
  inicializarFormularioModalProduto,
  normalizarConfiguracaoBandejaProduto,
  normalizarPesoReferenciaPaes,
  obterOrigemPadraoPorSetor,
  obterUnidadesPermitidasProduto,
  permiteBandejaProducaoPaes,
  sugerirEstoqueMinimoProduto,
  validarEntradasParametrosEstoqueModal,
  validarQuantidadeContagemVitrine,
  validarQuantidadeReposicaoVitrine,
} from '../../domain/vitraEngine.ts';
import { BarcodeScannerModal } from './BarcodeScannerModal.tsx';

interface NovoProdutoModalProps {
  aberto: boolean;
  produtoEdicao?: ItemVitrineView | ProdutoSkina | null;
  onFechar: () => void;
  onCadastrar: (
    params: NovoProdutoManualParams
  ) => Promise<{ ok: boolean; erro?: string }> | { ok: boolean; erro?: string };
  onEditar?: (
    produtoId: string,
    params: NovoProdutoManualParams
  ) => Promise<{ ok: boolean; erro?: string }> | { ok: boolean; erro?: string };
  onSolicitarRemocao?: (produto: ItemVitrineView | ProdutoSkina) => void;
}

<<<<<<< HEAD
const OPCOES_ORIGEM_PRODUTO: readonly OrigemProdutoDb[] = [
  'producao_propria',
  'revenda',
  'terceirizado',
] as const;

const DESCRICAO_FLUXO_ORIGEM: Record<OrigemProdutoDb, string> = {
  producao_propria:
    'Fabricação interna na padaria · Entra em Pedir para Repor quando em alerta',
  revenda:
    'Produto pronto para revenda · Entra em Pedir para Repor quando em alerta',
  terceirizado:
    'Fornecedor externo parceiro · Entra em Pedir para Repor quando em alerta',
};

const ESTILO_SELO_ORIGEM: Record<OrigemProdutoDb, string> = {
  producao_propria: 'border-[#3B6244]/40 bg-[#DCEEE0] text-[#1F3F26]',
  terceirizado: 'border-[#C86D51]/45 bg-[#FADAD3] text-[#7F2312]',
  revenda: 'border-[#8C735F]/50 bg-[#EDE0D1] text-[#2C1E18]',
=======
const DESCRICAO_FLUXO_ORIGEM: Record<OrigemProdutoDb, string> = {
  producao_propria: 'Entra em Pedir para Repor quando em alerta',
  terceirizado: 'Entra em Pedir para Repor (fornecedor externo)',
  revenda: 'Entra em Pedir para Repor quando em alerta',
};

const ESTILO_SELO_ORIGEM: Record<OrigemProdutoDb, string> = {
  producao_propria: 'border-[#4E7A58]/30 bg-[#E7F2EA] text-[#2A4C32]',
  terceirizado: 'border-[#C86D51]/35 bg-[#C86D51]/15 text-[#8F3A20]',
  revenda: 'border-[#D5C3B0] bg-[#EDE0D1] text-[#4A3228]',
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
};

export function NovoProdutoModal({
  aberto,
  produtoEdicao = null,
  onFechar,
  onCadastrar,
  onEditar,
  onSolicitarRemocao,
}: NovoProdutoModalProps) {
  const { estado, ultimasConferencias } = useBakery();
  const modoEdicao = Boolean(produtoEdicao);
  const inicial = inicializarFormularioModalProduto(produtoEdicao);

  const [nome, setNome] = useState<string>(inicial.nome);
  const [categoria, setCategoria] = useState<CategoriaProdutoVitrine>(
    inicial.categoria
  );
  const [origemProduto, setOrigemProduto] = useState<OrigemProdutoDb>(
    inicial.origemProduto
  );
  const [codigoPdv, setCodigoPdv] = useState<string>(inicial.codigoPdv);
  const [unidade, setUnidade] = useState<UnidadeVitrine>(inicial.unidade);
  const [saldoInicial, setSaldoInicial] = useState<string>(
    inicial.saldoInicial
  );
  const [estoqueMinimo, setEstoqueMinimo] = useState<string>(
    inicial.estoqueMinimo
  );
  const [estoqueIdeal, setEstoqueIdeal] = useState<string>(
    inicial.estoqueIdeal
  );
  const [capacidadeBandeja, setCapacidadeBandeja] = useState<string>(
    inicial.capacidadeBandeja
  );
  const [pesoReferenciaKg, setPesoReferenciaKg] = useState<string>(
    inicial.pesoReferenciaKg
  );
  const [basePesoReferencia, setBasePesoReferencia] =
    useState<BasePesoReferenciaPaes>(inicial.basePesoReferencia);
  const [salvando, setSalvando] = useState<boolean>(false);
  const [erro, setErro] = useState<string | null>(null);
  const [scannerCodigoAberto, setScannerCodigoAberto] =
    useState<boolean>(false);

  useDialogAcessivel({
    aberto: aberto && !scannerCodigoAberto,
    bloqueado: salvando,
    onFechar,
  });

  const abertoAnteriorRef = useRef<boolean>(false);
  const produtoIdSincronizadoRef = useRef<string | null>(null);

<<<<<<< HEAD
  const origemSincronizada: OrigemProdutoDb = origemProduto;
=======
  const origemSincronizada: OrigemProdutoDb =
    categoria === 'salgados' ? 'terceirizado' : origemProduto;
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
  const permiteBandeja = permiteBandejaProducaoPaes(
    categoria,
    origemSincronizada
  );
  const unidadesPermitidas = obterUnidadesPermitidasProduto(
    categoria,
    origemSincronizada
  );
  const unidadeEfetiva: UnidadeVitrine = permiteBandeja ? unidade : 'un';

  // Sugestão inteligente de quantidade mínima (baseada no histórico de movimentações/conferências ou giro do setor)
  const sugestaoMinimo = useMemo(() => {
    const valIdeal = validarQuantidadeReposicaoVitrine(estoqueIdeal);
    const idealBase =
      valIdeal.valido && valIdeal.quantidade !== null
        ? valIdeal.quantidade
        : 15;
    const valCap = validarQuantidadeReposicaoVitrine(capacidadeBandeja);
    const capBase =
      permiteBandeja && valCap.valido && valCap.quantidade !== null
        ? valCap.quantidade
        : null;

    return sugerirEstoqueMinimoProduto({
      produtoId: produtoEdicao?.id ?? null,
      categoria,
      estoqueIdeal: idealBase,
      unidade: unidadeEfetiva,
      capacidadeBandeja: capBase,
      conferenciasHistoricas: ultimasConferencias,
      movimentacoes: estado.movimentacoes,
    });
  }, [
    produtoEdicao?.id,
    categoria,
    estoqueIdeal,
    unidadeEfetiva,
    permiteBandeja,
    capacidadeBandeja,
    ultimasConferencias,
    estado.movimentacoes,
  ]);

  useEffect(() => {
    if (!aberto) {
      abertoAnteriorRef.current = false;
      produtoIdSincronizadoRef.current = null;
      return;
    }

    const idAtual = produtoEdicao?.id ?? null;
    const acabouDeAbrir = !abertoAnteriorRef.current;
    const trocouProduto = produtoIdSincronizadoRef.current !== idAtual;

    if (acabouDeAbrir || trocouProduto) {
      const form = inicializarFormularioModalProduto(produtoEdicao);
      setNome(form.nome);
      setCategoria(form.categoria);
      setOrigemProduto(form.origemProduto);
      setCodigoPdv(form.codigoPdv);
      setUnidade(form.unidade);
      setSaldoInicial(form.saldoInicial);
      setEstoqueMinimo(form.estoqueMinimo);
      setEstoqueIdeal(form.estoqueIdeal);
      setCapacidadeBandeja(form.capacidadeBandeja);
      setPesoReferenciaKg(form.pesoReferenciaKg);
      setBasePesoReferencia(form.basePesoReferencia);
      setSalvando(false);
      setErro(null);

      abertoAnteriorRef.current = true;
      produtoIdSincronizadoRef.current = idAtual;
    }
  }, [aberto, produtoEdicao]);

  if (!aberto) return null;

  const resetarEFechar = () => {
    const padrao = inicializarFormularioModalProduto(null);
    setNome(padrao.nome);
    setCategoria(padrao.categoria);
    setOrigemProduto(padrao.origemProduto);
    setCodigoPdv(padrao.codigoPdv);
    setUnidade(padrao.unidade);
    setSaldoInicial(padrao.saldoInicial);
    setEstoqueMinimo(padrao.estoqueMinimo);
    setEstoqueIdeal(padrao.estoqueIdeal);
    setCapacidadeBandeja(padrao.capacidadeBandeja);
    setPesoReferenciaKg(padrao.pesoReferenciaKg);
    setBasePesoReferencia(padrao.basePesoReferencia);
    setSalvando(false);
    setErro(null);
    onFechar();
  };

  const handleAlterarSetor = (novoSetor: CategoriaProdutoVitrine) => {
    const novaOrigem = obterOrigemPadraoPorSetor(novoSetor);
    const aceitaBandeja = permiteBandejaProducaoPaes(novoSetor, novaOrigem);

    setCategoria(novoSetor);
    setOrigemProduto(novaOrigem);
    if (!aceitaBandeja) {
      setUnidade('un');
      setCapacidadeBandeja('');
      setPesoReferenciaKg('');
      setBasePesoReferencia('un');
    } else if (!pesoReferenciaKg.trim()) {
      setPesoReferenciaKg(formatarPesoKgBr(PADRAO_LOJA_PESO_UNIDADE_PAES_KG, false));
      setBasePesoReferencia('un');
    }
  };

<<<<<<< HEAD
  const handleAlterarOrigem = (novaOrigem: OrigemProdutoDb) => {
    const aceitaBandeja = permiteBandejaProducaoPaes(categoria, novaOrigem);
    setOrigemProduto(novaOrigem);
    if (!aceitaBandeja) {
      setUnidade('un');
      setCapacidadeBandeja('');
      setPesoReferenciaKg('');
      setBasePesoReferencia('un');
    } else if (!pesoReferenciaKg.trim()) {
      setPesoReferenciaKg(
        formatarPesoKgBr(PADRAO_LOJA_PESO_UNIDADE_PAES_KG, false)
      );
      setBasePesoReferencia('un');
    }
  };

=======
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
  const handleAplicarSugestaoMinimo = () => {
    setEstoqueMinimo(String(sugestaoMinimo.minimoSugerido));
    if (erro) setErro(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);

    const validacaoSaldo = validarQuantidadeContagemVitrine(saldoInicial);
    if (!validacaoSaldo.valido || validacaoSaldo.quantidade === null) {
      setErro(validacaoSaldo.erro ?? MENSAGEM_LIMITE_MAXIMO_CONTAGEM);
      return;
    }

    const validacaoEstoque = validarEntradasParametrosEstoqueModal(
      estoqueMinimo,
      estoqueIdeal
    );
    if (
      !validacaoEstoque.valido ||
      validacaoEstoque.estoqueMinimo === null ||
      validacaoEstoque.estoqueIdeal === null
    ) {
      setErro(validacaoEstoque.erro ?? MENSAGEM_MINIMO_MENOR_QUE_META);
      return;
    }
    const minimoNum = validacaoEstoque.estoqueMinimo;
    const idealNum = validacaoEstoque.estoqueIdeal;

    const configBandeja = normalizarConfiguracaoBandejaProduto({
      setor: categoria,
      origem: origemSincronizada,
      unidade: unidadeEfetiva,
      capacidadeBandeja: permiteBandeja ? capacidadeBandeja : null,
    });
    if (!configBandeja.valido) {
      setErro(configBandeja.erro ?? MENSAGEM_CAPACIDADE_BANDEJA_INVALIDA);
      return;
    }

    const configPeso = normalizarPesoReferenciaPaes({
      setor: categoria,
      origem: origemSincronizada,
      pesoReferenciaKg: permiteBandeja ? pesoReferenciaKg : null,
      basePesoReferencia: permiteBandeja ? basePesoReferencia : null,
    });
    if (!configPeso.valido) {
      setErro(configPeso.erro ?? MENSAGEM_PESO_REFERENCIA_INVALIDO);
      return;
    }

    setSalvando(true);

    try {
      const payload: NovoProdutoManualParams = {
        nome,
        categoria,
        origemProduto: origemSincronizada,
        codigoPdv,
        unidade: configBandeja.unidade,
        saldoInicial: validacaoSaldo.quantidade,
        estoqueMinimo: minimoNum,
        estoqueIdeal: idealNum,
        capacidadeBandeja: configBandeja.capacidadeBandeja,
        pesoReferenciaKg: configPeso.pesoReferenciaKg,
        basePesoReferencia: configPeso.basePesoReferencia,
      };

      const res =
        modoEdicao && produtoEdicao && onEditar
          ? await onEditar(produtoEdicao.id, payload)
          : await onCadastrar(payload);

      if (!res.ok) {
        setErro(
          res.erro ??
            (modoEdicao
              ? 'Não foi possível atualizar o produto.'
              : 'Não foi possível cadastrar o produto.')
        );
        return;
      }

      resetarEFechar();
    } finally {
      setSalvando(false);
    }
  };

  const handleCampoFocusCapture = (e: React.FocusEvent<HTMLFormElement>) => {
    const alvo = e.target;
    if (
      alvo instanceof HTMLInputElement ||
      alvo instanceof HTMLSelectElement ||
      alvo instanceof HTMLTextAreaElement
    ) {
      window.setTimeout(() => {
        alvo.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }, 120);
    }
  };

  const classeInputBase =
    'block h-12 min-h-[48px] w-full max-w-full min-w-0 appearance-none rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3.5 text-[16px] leading-normal text-[#2C1E18] focus:border-[#4A3228] focus:bg-[#FBF6EF] focus:outline-none disabled:opacity-60';

  const minimoJaIgualSugestao =
    estoqueMinimo.trim() === String(sugestaoMinimo.minimoSugerido);

  const previaEquivalenciaPaes = (() => {
    if (!permiteBandeja) return null;
    const valSaldo = validarQuantidadeContagemVitrine(saldoInicial);
    const qtdPrevia =
      valSaldo.valido && valSaldo.quantidade !== null ? valSaldo.quantidade : 0;
    const cfgBandeja = normalizarConfiguracaoBandejaProduto({
      setor: categoria,
      origem: origemSincronizada,
      unidade: unidadeEfetiva,
      capacidadeBandeja,
    });
    const cfgPeso = normalizarPesoReferenciaPaes({
      setor: categoria,
      origem: origemSincronizada,
      pesoReferenciaKg,
      basePesoReferencia,
    });
    if (!cfgBandeja.valido || !cfgPeso.valido) return null;
    return formatarEquivalenciaBandejaPaes({
      categoria,
      origem: origemSincronizada,
      unidade: cfgBandeja.unidade,
      quantidadeAtual: qtdPrevia,
      equivalencia: {
        unidadeVenda: cfgBandeja.unidade,
        capacidadeBandeja: cfgBandeja.capacidadeBandeja,
        pesoReferenciaKg: cfgPeso.pesoReferenciaKg,
        basePesoReferencia: cfgPeso.basePesoReferencia,
      },
    });
  })();

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="novo-produto-titulo"
        data-testid="novo-produto-modal"
        className="fixed inset-0 z-50 flex h-[100dvh] max-h-[100dvh] w-full max-w-full items-end justify-center overflow-hidden bg-[#2C1E18]/55 p-0 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur-xs sm:items-center sm:p-4"
      >
        <div className="max-h-[90dvh] w-full max-w-lg min-w-0 overflow-x-hidden overflow-y-auto overscroll-contain rounded-t-3xl border border-[#DFD2C2] bg-[#FBF6EF] p-4 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] shadow-vitra-lg sm:rounded-2xl sm:p-6">
          <div className="flex min-w-0 items-center justify-between gap-3 border-b border-[#DFD2C2] pb-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#4A3228] text-[#FAF4EC]">
                {modoEdicao ? (
                  <Pencil className="h-4 w-4" />
                ) : (
                  <PackagePlus className="h-5 w-5" />
                )}
              </div>
              <h2
                id="novo-produto-titulo"
                data-testid="novo-produto-modal-titulo"
                className="min-w-0 break-words text-base font-bold tracking-tight text-[#2C1E18] sm:text-lg"
              >
                {modoEdicao ? 'Editar Produto' : 'Novo Produto no Catálogo'}
              </h2>
            </div>

            <button
              type="button"
              onClick={resetarEFechar}
              disabled={salvando}
              data-testid="novo-produto-fechar-btn"
              aria-label={
                modoEdicao
                  ? 'Fechar edição de produto'
                  : 'Fechar cadastro de produto'
              }
              className="flex min-h-[44px] min-w-[44px] shrink-0 touch-manipulation items-center justify-center rounded-xl border border-transparent text-2xl leading-none font-normal text-[#6E584C] transition-colors hover:border-[#DFD2C2] hover:bg-[#EDE0D1] hover:text-[#2C1E18] disabled:opacity-50"
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>

          <form
            onSubmit={(e) => void handleSubmit(e)}
            onFocusCapture={handleCampoFocusCapture}
            className="mt-4 min-w-0 space-y-4"
          >
            {erro && (
              <div
                role="alert"
                data-testid="novo-produto-erro"
                className="rounded-xl border border-[#B53A22]/40 bg-[#FCE8E4] px-3.5 py-2.5 text-xs font-semibold break-words text-[#9A2F1B]"
              >
                {erro}
              </div>
            )}

            {/* Nome do produto */}
            <div className="min-w-0">
              <label
                htmlFor="np-nome"
                className="mb-1 block text-xs font-semibold text-[#4A3228]"
              >
                Nome do produto *
              </label>
              <input
                id="np-nome"
                data-testid="novo-produto-nome-input"
                type="text"
                required
                disabled={salvando}
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: Pão Francês ou Coxinha de Frango"
                className={`${classeInputBase} font-medium`}
              />
            </div>

            {/* Setor + Unidade */}
            <div className="space-y-2.5">
              <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <label
                    htmlFor="np-categoria"
                    className="mb-1 block text-xs font-semibold text-[#4A3228]"
                  >
                    Setor
                  </label>
                  <div className="relative w-full max-w-full min-w-0">
                    <select
                      id="np-categoria"
                      data-testid="novo-produto-categoria-select"
                      disabled={salvando}
                      value={categoria}
                      onChange={(e) =>
                        handleAlterarSetor(
                          e.target.value as CategoriaProdutoVitrine
                        )
                      }
                      className={`${classeInputBase} pr-10 font-medium`}
                    >
                      {CATALOGO_SETORES_VITRINE.map((setor) => (
                        <option key={setor.id} value={setor.id}>
                          {setor.rotuloModal}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      aria-hidden="true"
                      className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E584C]"
                    />
                  </div>
                </div>

                <div className="min-w-0">
                  <label
                    htmlFor="np-unidade"
                    className="mb-1 block text-xs font-semibold text-[#4A3228]"
                  >
                    Unidade
                  </label>
                  <div className="relative w-full max-w-full min-w-0">
                    <select
                      id="np-unidade"
                      data-testid="novo-produto-unidade-select"
                      disabled={salvando}
                      value={unidadeEfetiva}
                      onChange={(e) =>
                        setUnidade(e.target.value as UnidadeVitrine)
                      }
                      className={`${classeInputBase} pr-10 font-medium`}
                    >
                      {unidadesPermitidas.includes('un') && (
                        <option value="un">Unidade (un)</option>
                      )}
                      {unidadesPermitidas.includes('bdj') && (
                        <option value="bdj">Bandeja (bdj)</option>
                      )}
                      {unidadesPermitidas.includes('kg') && (
                        <option value="kg">Quilograma (kg)</option>
                      )}
                    </select>
                    <ChevronDown
                      aria-hidden="true"
                      className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E584C]"
                    />
                  </div>
                </div>
              </div>

              <div
                data-testid="novo-produto-origem-resumo"
<<<<<<< HEAD
                className="min-w-0 space-y-2 rounded-xl border border-[#DFD2C2] bg-[#F5ECE2]/80 p-3 text-xs"
              >
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                  <span
                    id="np-origem-label"
                    className="font-semibold text-[#4A3228]"
                  >
                    Origem do produto *
                  </span>
                  <span
                    data-testid="novo-produto-origem-badge"
                    className={`inline-flex max-w-full min-w-0 items-center break-words rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${ESTILO_SELO_ORIGEM[origemSincronizada]}`}
=======
                className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DFD2C2]/85 bg-[#F5ECE2]/70 px-3 py-2 text-xs"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#4A3228]">Origem:</span>
                  <span
                    data-testid="novo-produto-origem-badge"
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${ESTILO_SELO_ORIGEM[origemSincronizada]}`}
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
                  >
                    {ROTULO_ORIGEM_PRODUTO[origemSincronizada]}
                  </span>
                </div>
<<<<<<< HEAD

                <div
                  role="group"
                  aria-labelledby="np-origem-label"
                  data-testid="novo-produto-origem-selector"
                  className="grid min-w-0 grid-cols-1 gap-1.5 min-[420px]:grid-cols-3"
                >
                  {OPCOES_ORIGEM_PRODUTO.map((opcao) => {
                    const ativa = origemSincronizada === opcao;
                    return (
                      <button
                        key={opcao}
                        type="button"
                        disabled={salvando}
                        aria-pressed={ativa}
                        data-testid={`novo-produto-origem-btn-${opcao}`}
                        onClick={() => handleAlterarOrigem(opcao)}
                        className={`inline-flex min-h-[44px] min-w-0 touch-manipulation items-center justify-center rounded-xl border px-2.5 py-2 text-center text-xs font-bold leading-tight transition-colors disabled:opacity-55 ${
                          ativa
                            ? 'border-[#3D281E] bg-[#4A3228] text-[#FAF4EC] shadow-xs'
                            : 'border-[#D5C3B0] bg-[#FBF6EF] text-[#4A3228] hover:bg-[#EDE0D1]'
                        }`}
                      >
                        <span className="min-w-0 break-words whitespace-normal">
                          {ROTULO_ORIGEM_PRODUTO[opcao]}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <p
                  data-testid="novo-produto-origem-apoio"
                  className="min-w-0 break-words text-[11px] font-medium leading-snug text-[#4A3228]"
                >
                  {DESCRICAO_FLUXO_ORIGEM[origemSincronizada]}
                </p>
=======
                <span className="min-w-0 break-words text-[11px] text-[#6E584C]">
                  {DESCRICAO_FLUXO_ORIGEM[origemSincronizada]}
                </span>
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
              </div>
            </div>

            {/* Saldo, Meta ideal e Estoque mínimo (teto 120, máx. 3 dígitos) */}
            <div className="grid min-w-0 grid-cols-2 gap-3 min-[420px]:grid-cols-3">
              <div className="min-w-0">
                <label
                  htmlFor="np-saldo"
                  className="mb-1 block break-words text-xs font-semibold text-[#4A3228]"
                >
                  Saldo ({unidadeEfetiva})
                </label>
                <input
                  id="np-saldo"
                  data-testid="novo-produto-saldo-input"
                  type="number"
                  onKeyDown={bloquearTeclasNaoInteiras}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  min={0}
                  max={LIMITE_MAXIMO_QUANTIDADE_VITRINE}
                  maxLength={MAX_DIGITOS_QUANTIDADE_VITRINE}
                  step={1}
                  required
                  disabled={salvando}
                  value={saldoInicial}
                  onChange={(e) =>
                    setSaldoInicial(limitarTresDigitosInteiros(e.target.value))
                  }
                  className={`${classeInputBase} font-bold tabular-nums`}
                />
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="np-ideal"
                  className="mb-1 block break-words text-xs font-semibold text-[#4A3228]"
                >
                  Meta ideal
                </label>
                <input
                  id="np-ideal"
                  data-testid="novo-produto-ideal-input"
                  type="number"
                  onKeyDown={bloquearTeclasNaoInteiras}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  min={1}
                  max={LIMITE_MAXIMO_QUANTIDADE_VITRINE}
                  maxLength={MAX_DIGITOS_QUANTIDADE_VITRINE}
                  step={1}
                  required
                  disabled={salvando}
                  value={estoqueIdeal}
                  onChange={(e) =>
                    setEstoqueIdeal(limitarTresDigitosInteiros(e.target.value))
                  }
                  className={`${classeInputBase} font-bold tabular-nums`}
                />
              </div>

              <div className="col-span-2 min-w-0 min-[420px]:col-span-1">
                <label
                  htmlFor="np-minimo"
                  className="mb-1 block break-words text-xs font-semibold text-[#4A3228]"
                >
                  Mínimo (alerta)
                </label>
                <input
                  id="np-minimo"
                  data-testid="novo-produto-minimo-input"
                  type="number"
                  onKeyDown={bloquearTeclasNaoInteiras}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  min={0}
                  max={LIMITE_MAXIMO_QUANTIDADE_VITRINE}
                  maxLength={MAX_DIGITOS_QUANTIDADE_VITRINE}
                  step={1}
                  required
                  disabled={salvando}
                  value={estoqueMinimo}
                  onChange={(e) =>
                    setEstoqueMinimo(limitarTresDigitosInteiros(e.target.value))
                  }
                  className={`${classeInputBase} font-bold tabular-nums`}
                />
              </div>
            </div>

            {/* Sugestão de Quantidade Mínima (pode ser aceita ou editada manualmente) */}
            <div
              data-testid="sugestao-estoque-minimo-box"
              className="flex min-w-0 flex-col gap-2 overflow-hidden rounded-xl border border-[#D97706]/30 bg-[#FBF0D9]/65 p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="flex min-w-0 items-start gap-1.5 text-xs font-bold text-[#78350F]">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B45309]" />
                  <span className="min-w-0 break-words">
                    Sugestão de mínimo: {sugestaoMinimo.minimoSugerido}{' '}
                    {unidadeEfetiva}
                  </span>
                </p>
                <p className="break-words text-[11px] leading-snug text-[#8A3E07]">
                  {sugestaoMinimo.justificativa}
                </p>
              </div>

              <button
                type="button"
                disabled={salvando || minimoJaIgualSugestao}
                onClick={handleAplicarSugestaoMinimo}
                data-testid="sugerir-minimo-btn"
                className="inline-flex min-h-[40px] max-w-full shrink-0 touch-manipulation items-center justify-center whitespace-normal break-words rounded-xl border border-[#B45309]/40 bg-[#FBF6EF] px-3 py-1.5 text-center text-xs font-bold text-[#78350F] transition-colors hover:bg-[#F6E3BC] disabled:opacity-55"
              >
                {minimoJaIgualSugestao
                  ? 'Sugestão aplicada'
                  : `Usar ${sugestaoMinimo.minimoSugerido} ${unidadeEfetiva}`}
              </button>
            </div>

            {/* Código de barras / QR Code / referência */}
            <div className="min-w-0">
              <label
                htmlFor="np-codigo-pdv"
                className="mb-1 block break-words text-xs font-semibold text-[#4A3228]"
              >
                Código de barras / ref. (opcional)
              </label>
              <div className="flex min-w-0 items-center gap-2">
                <input
                  id="np-codigo-pdv"
                  data-testid="novo-produto-codigo-input"
                  type="text"
                  disabled={salvando}
                  value={codigoPdv}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      setCodigoPdv((atual) =>
                        extrairCodigoLimpoDeLeitura(atual)
                      );
                    }
                  }}
                  onChange={(e) => setCodigoPdv(e.target.value)}
                  placeholder="Ex.: 7894900011517 ou 105"
                  className={`${classeInputBase} min-w-0 flex-1 font-semibold tabular-nums`}
                />
                <button
                  type="button"
                  disabled={salvando}
                  onClick={() => setScannerCodigoAberto(true)}
                  data-testid="modal-scan-codigo-btn"
                  aria-label="Ler código de barras com a câmera"
                  className="inline-flex h-12 min-h-[48px] shrink-0 touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-[#C86D51]/40 bg-[#F5ECE2] px-3 text-xs font-bold text-[#9A3F24] transition-colors hover:bg-[#EDE0D1] disabled:opacity-50"
                >
                  <ScanLine className="h-4 w-4 shrink-0" />
                  <span>Câmera</span>
                </button>
              </div>
            </div>

            {/* Controle exclusivo do setor de Pães: Bandeja + Peso de referência em kg */}
            {permiteBandeja && (
              <div
                data-testid="novo-produto-cap-bandeja-group"
                className="min-w-0 space-y-3 rounded-xl border border-[#DFD2C2] bg-[#F5ECE2]/55 p-3"
              >
                <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 sm:items-center sm:gap-3">
                  <div className="min-w-0">
                    <label
                      htmlFor="np-cap"
                      className="block break-words text-xs font-semibold text-[#4A3228]"
                    >
                      Capacidade da bandeja
                    </label>
                    <p className="mt-0.5 break-words text-[11px] text-[#6E584C]">
                      Unidades por bandeja cheia (padrão:{' '}
                      {PADRAO_LOJA_CAPACIDADE_BANDEJA_PAES} un)
                    </p>
                  </div>

                  <div className="flex min-w-0 items-center gap-2">
                    <input
                      id="np-cap"
                      data-testid="novo-produto-cap-input"
                      type="number"
                      onKeyDown={bloquearTeclasNaoInteiras}
                      inputMode="numeric"
                      pattern="[0-9]*"
                      min={1}
                      max={LIMITE_MAXIMO_QUANTIDADE_VITRINE}
                      maxLength={MAX_DIGITOS_QUANTIDADE_VITRINE}
                      step={1}
                      disabled={salvando}
                      value={capacidadeBandeja}
                      onChange={(e) =>
                        setCapacidadeBandeja(
                          limitarTresDigitosInteiros(e.target.value)
                        )
                      }
                      placeholder={`Ex.: ${PADRAO_LOJA_CAPACIDADE_BANDEJA_PAES}`}
                      className={`${classeInputBase} min-w-0 flex-1 bg-[#FBF6EF] font-bold tabular-nums`}
                    />
                    {capacidadeBandeja.trim() !==
                      String(PADRAO_LOJA_CAPACIDADE_BANDEJA_PAES) && (
                      <button
                        type="button"
                        disabled={salvando}
                        onClick={() =>
                          setCapacidadeBandeja(
                            String(PADRAO_LOJA_CAPACIDADE_BANDEJA_PAES)
                          )
                        }
                        data-testid="usar-padrao-bandeja-btn"
                        className="min-h-[48px] shrink-0 rounded-xl border border-[#DFD2C2] bg-[#FBF6EF] px-2.5 text-[11px] font-semibold text-[#4A3228] hover:bg-[#EDE0D1]"
                      >
                        Usar {PADRAO_LOJA_CAPACIDADE_BANDEJA_PAES}
                      </button>
                    )}
                  </div>
                </div>

                {/* Peso de referência para conversão em kg (exclusivo do setor de Pães) */}
                <div
                  data-testid="novo-produto-peso-paes-group"
                  className="min-w-0 space-y-2 border-t border-[#DFD2C2]/80 pt-3"
                >
                  <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="np-peso-kg"
                      className="block min-w-0 break-words text-xs font-semibold text-[#4A3228]"
                    >
                      Peso de referência em kg (exclusivo Pães)
                    </label>
                    <div
                      role="group"
                      aria-label="Base do peso de referência"
                      className="inline-flex max-w-full flex-wrap rounded-lg border border-[#DFD2C2] bg-[#FBF6EF] p-0.5"
                    >
                      <button
                        type="button"
                        disabled={salvando}
                        aria-pressed={basePesoReferencia === 'un'}
                        data-testid="novo-produto-base-peso-un-btn"
                        onClick={() => setBasePesoReferencia('un')}
                        className={`min-h-[34px] rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          basePesoReferencia === 'un'
                            ? 'bg-[#4A3228] text-[#FAF4EC]'
                            : 'text-[#6E584C] hover:text-[#2C1E18]'
                        }`}
                      >
                        Por unidade
                      </button>
                      <button
                        type="button"
                        disabled={salvando}
                        aria-pressed={basePesoReferencia === 'bdj'}
                        data-testid="novo-produto-base-peso-bdj-btn"
                        onClick={() => setBasePesoReferencia('bdj')}
                        className={`min-h-[34px] rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          basePesoReferencia === 'bdj'
                            ? 'bg-[#4A3228] text-[#FAF4EC]'
                            : 'text-[#6E584C] hover:text-[#2C1E18]'
                        }`}
                      >
                        Por bandeja
                      </button>
                    </div>
                  </div>

                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <div className="relative min-w-[9rem] flex-1">
                      <input
                        id="np-peso-kg"
                        data-testid="novo-produto-peso-kg-input"
                        type="text"
                        inputMode="decimal"
                        disabled={salvando}
                        value={pesoReferenciaKg}
                        onChange={(e) => {
                          const filtrado = e.target.value.replace(
                            /[^0-9.,]/g,
                            ''
                          );
                          setPesoReferenciaKg(filtrado);
                        }}
                        placeholder={
                          basePesoReferencia === 'bdj'
                            ? 'Ex.: 0,50 (kg/bdj)'
                            : 'Ex.: 0,05 (50g/un)'
                        }
                        className={`${classeInputBase} bg-[#FBF6EF] pr-14 font-bold tabular-nums`}
                      />
                      <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#6E584C]">
                        kg/{basePesoReferencia}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={salvando}
                      data-testid="usar-padrao-peso-paes-btn"
                      onClick={() => {
                        if (basePesoReferencia === 'bdj') {
                          const capNum = Number.parseInt(capacidadeBandeja, 10);
                          const capBase =
                            Number.isFinite(capNum) && capNum >= 1
                              ? capNum
                              : PADRAO_LOJA_CAPACIDADE_BANDEJA_PAES;
                          setPesoReferenciaKg(
                            formatarPesoKgBr(
                              capBase * PADRAO_LOJA_PESO_UNIDADE_PAES_KG,
                              false
                            )
                          );
                        } else {
                          setPesoReferenciaKg(
                            formatarPesoKgBr(
                              PADRAO_LOJA_PESO_UNIDADE_PAES_KG,
                              false
                            )
                          );
                        }
                      }}
                      className="min-h-[48px] shrink-0 rounded-xl border border-[#DFD2C2] bg-[#FBF6EF] px-2.5 text-[11px] font-semibold text-[#4A3228] hover:bg-[#EDE0D1]"
                    >
                      {basePesoReferencia === 'bdj'
                        ? 'Padrão bdj'
                        : '0,05 kg (50g)'}
                    </button>
                  </div>

                  {previaEquivalenciaPaes && (
                    <p
                      data-testid="novo-produto-previa-equivalencia-paes"
                      className="break-words rounded-lg border border-[#4E7A58]/30 bg-[#E7F2EA]/75 px-2.5 py-1.5 text-[11px] font-semibold tabular-nums text-[#2A4C32]"
                    >
                      Equivalência na vitrine: {previaEquivalenciaPaes}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Ações do rodapé */}
            <div className="flex flex-col-reverse gap-2 border-t border-[#DFD2C2] pt-3.5 sm:flex-row sm:items-center sm:justify-between">
              {modoEdicao && produtoEdicao && onSolicitarRemocao ? (
                <button
                  type="button"
                  disabled={salvando}
                  onClick={() => {
                    onFechar();
                    onSolicitarRemocao(produtoEdicao);
                  }}
                  data-testid="modal-remover-produto-btn"
                  className="flex min-h-[44px] w-full touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-[#B53A22]/30 bg-[#FCE8E4]/75 px-4 text-xs font-semibold text-[#9A2F1B] transition-colors hover:bg-[#FCE8E4] disabled:opacity-55 sm:w-auto"
                >
                  <Trash2 className="h-4 w-4 shrink-0" />
                  <span>Remover produto</span>
                </button>
              ) : (
                <span className="hidden sm:block" />
              )}

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
                <button
                  type="button"
                  disabled={salvando}
                  onClick={resetarEFechar}
                  className="flex min-h-[44px] w-full touch-manipulation items-center justify-center rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-4 text-xs font-semibold text-[#4A3228] transition-colors hover:bg-[#EDE0D1] sm:w-auto"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvando}
                  data-testid="novo-produto-submit-btn"
                  className="flex min-h-[48px] w-full touch-manipulation items-center justify-center gap-2 rounded-xl bg-[#4A3228] px-5 text-xs font-semibold text-[#FAF4EC] transition-colors hover:bg-[#3D281E] disabled:opacity-55 sm:min-h-[44px] sm:w-auto"
                >
                  {salvando ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                  ) : modoEdicao ? (
                    <Pencil className="h-4 w-4 shrink-0" />
                  ) : (
                    <PackagePlus className="h-4 w-4 shrink-0" />
                  )}
                  <span>
                    {salvando
                      ? 'Salvando...'
                      : modoEdicao
                      ? 'Salvar Alterações'
                      : 'Salvar Produto'}
                  </span>
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      <BarcodeScannerModal
        aberto={scannerCodigoAberto}
        titulo="Ler código do produto"
        onFechar={() => setScannerCodigoAberto(false)}
        onCodigoLido={(cod) => {
          setCodigoPdv(cod);
          setScannerCodigoAberto(false);
        }}
      />
    </>
  );
}
