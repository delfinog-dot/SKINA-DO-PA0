import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  ChevronDown,
  Loader2,
  PackagePlus,
  Pencil,
  Trash2,
} from 'lucide-react';
import type { NovoProdutoManualParams } from '../../context/BakeryContext.tsx';
import type {
  CategoriaProdutoVitrine,
  ItemVitrineView,
  ProdutoSkina,
  UnidadeVitrine,
} from '../../types/bakery.ts';
import type { OrigemProdutoDb } from '../../types/database.ts';
import {
  bloquearTeclasNaoInteiras,
  useDialogAcessivel,
} from '../../utils/a11yHooks.ts';
import {
  CATALOGO_SETORES_VITRINE,
  LIMITE_MAXIMO_QUANTIDADE_VITRINE,
  MENSAGEM_CAPACIDADE_BANDEJA_INVALIDA,
  MENSAGEM_LIMITE_MAXIMO_CONTAGEM,
  MENSAGEM_MINIMO_MENOR_QUE_META,
  ROTULO_ORIGEM_PRODUTO,
  inicializarFormularioModalProduto,
  normalizarConfiguracaoBandejaProduto,
  obterOrigemPadraoPorSetor,
  obterUnidadesPermitidasProduto,
  permiteBandejaProducaoPaes,
  validarEntradasParametrosEstoqueModal,
  validarQuantidadeContagemVitrine,
} from '../../domain/vitraEngine.ts';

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

const DESCRICAO_FLUXO_ORIGEM: Record<OrigemProdutoDb, string> = {
  producao_propria: 'Retirada interna para a vitrine',
  terceirizado: 'Pedido de reposição ao fornecedor',
  revenda: 'Estoque interno ou reposição de compra',
};

const ESTILO_SELO_ORIGEM: Record<OrigemProdutoDb, string> = {
  producao_propria: 'border-[#4E7A58]/30 bg-[#E7F2EA] text-[#2A4C32]',
  terceirizado: 'border-[#C86D51]/35 bg-[#C86D51]/15 text-[#8F3A20]',
  revenda: 'border-[#D5C3B0] bg-[#EDE0D1] text-[#4A3228]',
};

export function NovoProdutoModal({
  aberto,
  produtoEdicao = null,
  onFechar,
  onCadastrar,
  onEditar,
  onSolicitarRemocao,
}: NovoProdutoModalProps) {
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
  const [salvando, setSalvando] = useState<boolean>(false);
  const [erro, setErro] = useState<string | null>(null);

  // [ATEN-04] Escape fecha, bloqueia scroll do body e devolve o foco ao fechar
  useDialogAcessivel({ aberto: true, bloqueado: salvando, onFechar });

  const abertoAnteriorRef = useRef<boolean>(false);
  const produtoIdSincronizadoRef = useRef<string | null>(null);

  const origemSincronizada: OrigemProdutoDb =
    categoria === 'salgados' ? 'terceirizado' : origemProduto;
  const permiteBandeja = permiteBandejaProducaoPaes(
    categoria,
    origemSincronizada
  );
  const unidadesPermitidas = obterUnidadesPermitidasProduto(
    categoria,
    origemSincronizada
  );
  const unidadeEfetiva: UnidadeVitrine = permiteBandeja ? unidade : 'un';

  // Inicializa todos os campos sempre que o modal abre (isOpen) ou muda o produto.id em edição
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
    }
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

  const handleCampoFocusCapture = (
    e: React.FocusEvent<HTMLFormElement>
  ) => {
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="novo-produto-titulo"
      data-testid="novo-produto-modal"
      className="fixed inset-0 z-50 flex h-[100dvh] max-h-[100dvh] w-full max-w-full items-end justify-center overflow-hidden bg-[#2C1E18]/55 p-0 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div className="max-h-[90dvh] w-full max-w-lg overflow-x-hidden overflow-y-auto overscroll-contain rounded-t-3xl border border-[#DFD2C2] bg-[#FBF6EF] p-4 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] shadow-vitra-lg sm:rounded-2xl sm:p-6">
        {/* Cabeçalho limpo com título dinâmico e botão fechar (×) */}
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
              {modoEdicao ? 'Editar Produto' : 'Novo Produto na Vitrine'}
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

          {/* Setor + Unidade (empilhados sem aperto no mobile, lado a lado a partir de sm) */}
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
                  </select>
                  <ChevronDown
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E584C]"
                  />
                </div>
              </div>
            </div>

            {/* Origem sincronizada automaticamente pelo setor (limpa, sem parecer select quebrado) */}
            <div
              data-testid="novo-produto-origem-resumo"
              className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DFD2C2]/85 bg-[#F5ECE2]/70 px-3 py-2 text-xs"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="font-semibold text-[#4A3228]">Origem:</span>
                <span
                  data-testid="novo-produto-origem-badge"
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${ESTILO_SELO_ORIGEM[origemSincronizada]}`}
                >
                  {ROTULO_ORIGEM_PRODUTO[origemSincronizada]}
                </span>
              </div>
              <span className="min-w-0 break-words text-[11px] text-[#6E584C]">
                {DESCRICAO_FLUXO_ORIGEM[origemSincronizada]}
              </span>
            </div>
          </div>

          {/* Parâmetros de saldo, metas e código (2 colunas confortáveis em 360px–430px) */}
          <div className="grid min-w-0 grid-cols-1 gap-3 min-[360px]:grid-cols-2">
            <div className="min-w-0">
              <label
                htmlFor="np-saldo"
                className="mb-1 block break-words text-xs font-semibold text-[#4A3228]"
              >
                Saldo atual ({unidadeEfetiva})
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
                step={1}
                required
                disabled={salvando}
                value={saldoInicial}
                onChange={(e) => setSaldoInicial(e.target.value)}
                className={`${classeInputBase} font-bold tabular-nums`}
              />
            </div>

            <div className="min-w-0">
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
                step={1}
                required
                disabled={salvando}
                value={estoqueMinimo}
                onChange={(e) => setEstoqueMinimo(e.target.value)}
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
                step={1}
                required
                disabled={salvando}
                value={estoqueIdeal}
                onChange={(e) => setEstoqueIdeal(e.target.value)}
                className={`${classeInputBase} font-bold tabular-nums`}
              />
            </div>

            <div className="min-w-0">
              <label
                htmlFor="np-codigo-pdv"
                className="mb-1 block break-words text-xs font-semibold text-[#4A3228]"
              >
                Código ref. (opcional)
              </label>
              <input
                id="np-codigo-pdv"
                data-testid="novo-produto-codigo-input"
                type="text"
                disabled={salvando}
                value={codigoPdv}
                onChange={(e) => setCodigoPdv(e.target.value)}
                placeholder="Ex.: 105"
                className={`${classeInputBase} font-semibold tabular-nums`}
              />
            </div>
          </div>

          {/* Cap. bandeja visível exclusivamente para Pães / Padaria (Produção Própria) */}
          {permiteBandeja && (
            <div
              data-testid="novo-produto-cap-bandeja-group"
              className="min-w-0 rounded-xl border border-[#DFD2C2] bg-[#F5ECE2]/55 p-3"
            >
              <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 sm:items-center sm:gap-3">
                <div className="min-w-0">
                  <label
                    htmlFor="np-cap"
                    className="block break-words text-xs font-semibold text-[#4A3228]"
                  >
                    Cap. bandeja (opcional)
                  </label>
                  <p className="mt-0.5 break-words text-[11px] text-[#6E584C]">
                    Unidades por bandeja cheia
                  </p>
                </div>

                <input
                  id="np-cap"
                  data-testid="novo-produto-cap-input"
                  type="number"
                  onKeyDown={bloquearTeclasNaoInteiras}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  min={1}
                  max={LIMITE_MAXIMO_QUANTIDADE_VITRINE}
                  step={1}
                  disabled={salvando}
                  value={capacidadeBandeja}
                  onChange={(e) => setCapacidadeBandeja(e.target.value)}
                  placeholder="Ex.: 25"
                  className={`${classeInputBase} bg-[#FBF6EF] font-bold tabular-nums`}
                />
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
                    : 'Salvar na Vitrine'}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
