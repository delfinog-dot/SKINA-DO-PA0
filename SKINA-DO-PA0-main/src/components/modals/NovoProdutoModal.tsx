import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ChevronDown, Loader2, PackagePlus, Pencil, Trash2, X } from 'lucide-react';
import type { NovoProdutoManualParams } from '../../context/BakeryContext.tsx';
import type {
  CategoriaProdutoVitrine,
  ItemVitrineView,
  ProdutoSkina,
  UnidadeVitrine,
} from '../../types/bakery.ts';
import type { OrigemProdutoDb } from '../../types/database.ts';
import {
  MENSAGEM_MINIMO_MENOR_QUE_META,
  validarParametrosEstoqueProduto,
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

export function NovoProdutoModal({
  aberto,
  produtoEdicao = null,
  onFechar,
  onCadastrar,
  onEditar,
  onSolicitarRemocao,
}: NovoProdutoModalProps) {
  const modoEdicao = Boolean(produtoEdicao);

  const [nome, setNome] = useState<string>('');
  const [categoria, setCategoria] = useState<CategoriaProdutoVitrine>('forno');
  const [origemProduto, setOrigemProduto] =
    useState<OrigemProdutoDb>('producao_propria');
  const [codigoPdv, setCodigoPdv] = useState<string>('');
  const [unidade, setUnidade] = useState<UnidadeVitrine>('un');
  const [saldoInicial, setSaldoInicial] = useState<string>('10');
  const [estoqueMinimo, setEstoqueMinimo] = useState<string>('4');
  const [estoqueIdeal, setEstoqueIdeal] = useState<string>('15');
  const [capacidadeBandeja, setCapacidadeBandeja] = useState<string>('10');
  const [salvando, setSalvando] = useState<boolean>(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!aberto) return;

    if (produtoEdicao) {
      setNome(produtoEdicao.nome);
      setCategoria(produtoEdicao.categoria);
      setOrigemProduto(
        produtoEdicao.categoria === 'salgados'
          ? 'terceirizado'
          : produtoEdicao.origem ?? 'producao_propria'
      );
      setCodigoPdv(produtoEdicao.codigoPdv ?? '');
      setUnidade(produtoEdicao.unidade);
      setSaldoInicial(String(produtoEdicao.quantidadeAtual));
      setEstoqueMinimo(String(produtoEdicao.estoqueMinimo));
      setEstoqueIdeal(String(produtoEdicao.estoqueIdeal));
      setCapacidadeBandeja(
        String(Math.max(1, produtoEdicao.equivalencia.capacidadeBandeja))
      );
    } else {
      setNome('');
      setCategoria('forno');
      setOrigemProduto('producao_propria');
      setCodigoPdv('');
      setUnidade('un');
      setSaldoInicial('10');
      setEstoqueMinimo('4');
      setEstoqueIdeal('15');
      setCapacidadeBandeja('10');
    }

    setSalvando(false);
    setErro(null);
  }, [aberto, produtoEdicao]);

  if (!aberto) return null;

  const resetarEFechar = () => {
    setNome('');
    setCodigoPdv('');
    setSaldoInicial('10');
    setEstoqueMinimo('4');
    setEstoqueIdeal('15');
    setCapacidadeBandeja('10');
    setSalvando(false);
    setErro(null);
    onFechar();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);

    const minimoNum = Number.parseInt(estoqueMinimo, 10);
    const idealNum = Number.parseInt(estoqueIdeal, 10);
    const validacao = validarParametrosEstoqueProduto(minimoNum, idealNum);
    if (!validacao.valido) {
      setErro(validacao.erro ?? MENSAGEM_MINIMO_MENOR_QUE_META);
      return;
    }

    setSalvando(true);

    try {
      const payload: NovoProdutoManualParams = {
        nome,
        categoria,
        origemProduto,
        codigoPdv,
        unidade,
        saldoInicial: Number.parseInt(saldoInicial, 10) || 0,
        estoqueMinimo: minimoNum,
        estoqueIdeal: idealNum,
        capacidadeBandeja: Number.parseInt(capacidadeBandeja, 10) || 1,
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="novo-produto-titulo"
      data-testid="novo-produto-modal"
      className="fixed inset-0 z-50 flex h-[100dvh] max-h-[100dvh] w-full max-w-full items-end justify-center overflow-hidden bg-[#2C1E18]/55 p-0 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div className="max-h-[90dvh] w-full max-w-xl overflow-x-hidden overflow-y-auto overscroll-contain rounded-t-3xl border border-[#DFD2C2] bg-[#FBF6EF] p-4 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] shadow-vitra-lg sm:rounded-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-[#DFD2C2] pb-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#4A3228] text-[#FAF4EC]">
              {modoEdicao ? (
                <Pencil className="h-5 w-5" />
              ) : (
                <PackagePlus className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="novo-produto-titulo"
                className="text-base font-bold break-words text-[#2C1E18]"
              >
                {modoEdicao
                  ? 'Editar Produto da Vitrine'
                  : 'Novo Produto na Vitrine'}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={resetarEFechar}
            disabled={salvando}
            aria-label={
              modoEdicao
                ? 'Fechar edição de produto'
                : 'Fechar cadastro de produto'
            }
            className="flex min-h-[44px] min-w-[44px] shrink-0 touch-manipulation items-center justify-center rounded-xl text-[#6E584C] hover:bg-[#EDE0D1]"
          >
            <X className="h-5 w-5" />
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
              className="rounded-xl border border-[#B53A22]/40 bg-[#FCE8E4] px-3.5 py-2.5 text-xs font-semibold text-[#9A2F1B]"
            >
              {erro}
            </div>
          )}

          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="min-w-0 sm:col-span-2">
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
                placeholder="Ex.: Empada de Frango"
                className="block h-12 min-h-[48px] w-full max-w-full min-w-0 appearance-none rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3.5 text-base font-medium text-[#2C1E18] focus:border-[#4A3228] focus:bg-[#FBF6EF] focus:outline-none"
              />
            </div>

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
                  onChange={(e) => {
                    const val = e.target.value as CategoriaProdutoVitrine;
                    setCategoria(val);
                    if (val === 'salgados') {
                      setOrigemProduto('terceirizado');
                      setUnidade('un');
                    } else if (val === 'bebidas') {
                      setOrigemProduto('revenda');
                      setUnidade('un');
                    } else {
                      setOrigemProduto('producao_propria');
                      setUnidade('un');
                    }
                  }}
                  className="block h-12 min-h-[48px] w-full max-w-full min-w-0 appearance-none rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] pl-3.5 pr-10 text-base font-medium text-[#2C1E18] focus:border-[#4A3228] focus:bg-[#FBF6EF] focus:outline-none"
                >
                  <option value="forno">Panificação & Forno</option>
                  <option value="salgados">Salgados (Terceirizado)</option>
                  <option value="confeitaria">Confeitaria & Bolos</option>
                  <option value="bebidas">Bebidas</option>
                  <option value="subprodutos">Outros</option>
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E584C]"
                />
              </div>
            </div>

            <div className="min-w-0">
              <label
                htmlFor="np-origem"
                className="mb-1 block text-xs font-semibold text-[#4A3228]"
              >
                Origem
              </label>
              <div className="relative w-full max-w-full min-w-0">
                <select
                  id="np-origem"
                  disabled={salvando || categoria === 'salgados'}
                  value={
                    categoria === 'salgados' ? 'terceirizado' : origemProduto
                  }
                  onChange={(e) =>
                    setOrigemProduto(e.target.value as OrigemProdutoDb)
                  }
                  className="block h-12 min-h-[48px] w-full max-w-full min-w-0 appearance-none rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] pl-3.5 pr-10 text-base font-medium text-[#2C1E18] focus:border-[#4A3228] focus:bg-[#FBF6EF] focus:outline-none disabled:opacity-65"
                >
                  <option value="producao_propria">Produção Própria</option>
                  <option value="terceirizado">Terceirizado</option>
                  <option value="revenda">Revenda</option>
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
                  disabled={salvando}
                  value={unidade}
                  onChange={(e) => setUnidade(e.target.value as UnidadeVitrine)}
                  className="block h-12 min-h-[48px] w-full max-w-full min-w-0 appearance-none rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] pl-3.5 pr-10 text-base font-medium text-[#2C1E18] focus:border-[#4A3228] focus:bg-[#FBF6EF] focus:outline-none"
                >
                  <option value="un">Unidade (un)</option>
                  <option value="bdj">Bandeja (bdj)</option>
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E584C]"
                />
              </div>
            </div>

            <div className="min-w-0">
              <label
                htmlFor="np-codigo-pdv"
                className="mb-1 block text-xs font-semibold text-[#4A3228]"
              >
                Código de referência (opcional)
              </label>
              <input
                id="np-codigo-pdv"
                data-testid="novo-produto-codigo-input"
                type="text"
                disabled={salvando}
                value={codigoPdv}
                onChange={(e) => setCodigoPdv(e.target.value)}
                placeholder="Ex.: 405"
                className="block h-12 min-h-[48px] w-full max-w-full min-w-0 appearance-none rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3.5 text-base font-semibold tabular-nums text-[#2C1E18] focus:border-[#4A3228] focus:bg-[#FBF6EF] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="min-w-0">
              <label
                htmlFor="np-saldo"
                className="mb-1 block truncate text-xs font-semibold text-[#4A3228]"
              >
                Saldo atual
              </label>
              <input
                id="np-saldo"
                data-testid="novo-produto-saldo-input"
                type="number"
                inputMode="numeric"
                pattern="[0-9]*"
                min="0"
                required
                disabled={salvando}
                value={saldoInicial}
                onChange={(e) => setSaldoInicial(e.target.value)}
                className="block h-12 min-h-[48px] w-full max-w-full min-w-0 appearance-none rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3 text-base font-bold tabular-nums text-[#2C1E18] focus:border-[#4A3228] focus:bg-[#FBF6EF] focus:outline-none"
              />
            </div>

            <div className="min-w-0">
              <label
                htmlFor="np-minimo"
                className="mb-1 block truncate text-xs font-semibold text-[#4A3228]"
              >
                Mínimo (alerta)
              </label>
              <input
                id="np-minimo"
                data-testid="novo-produto-minimo-input"
                type="number"
                inputMode="numeric"
                pattern="[0-9]*"
                min="0"
                required
                disabled={salvando}
                value={estoqueMinimo}
                onChange={(e) => setEstoqueMinimo(e.target.value)}
                className="block h-12 min-h-[48px] w-full max-w-full min-w-0 appearance-none rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3 text-base font-bold tabular-nums text-[#2C1E18] focus:border-[#4A3228] focus:bg-[#FBF6EF] focus:outline-none"
              />
            </div>

            <div className="min-w-0">
              <label
                htmlFor="np-ideal"
                className="mb-1 block truncate text-xs font-semibold text-[#4A3228]"
              >
                Meta ideal
              </label>
              <input
                id="np-ideal"
                data-testid="novo-produto-ideal-input"
                type="number"
                inputMode="numeric"
                pattern="[0-9]*"
                min="1"
                required
                disabled={salvando}
                value={estoqueIdeal}
                onChange={(e) => setEstoqueIdeal(e.target.value)}
                className="block h-12 min-h-[48px] w-full max-w-full min-w-0 appearance-none rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3 text-base font-bold tabular-nums text-[#2C1E18] focus:border-[#4A3228] focus:bg-[#FBF6EF] focus:outline-none"
              />
            </div>

            <div className="min-w-0">
              <label
                htmlFor="np-cap"
                className="mb-1 block truncate text-xs font-semibold text-[#4A3228]"
              >
                Cap. bandeja
              </label>
              <input
                id="np-cap"
                type="number"
                inputMode="numeric"
                pattern="[0-9]*"
                min="1"
                required
                disabled={salvando}
                value={capacidadeBandeja}
                onChange={(e) => setCapacidadeBandeja(e.target.value)}
                className="block h-12 min-h-[48px] w-full max-w-full min-w-0 appearance-none rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3 text-base font-bold tabular-nums text-[#2C1E18] focus:border-[#4A3228] focus:bg-[#FBF6EF] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-[#DFD2C2] pt-3 sm:flex-row sm:items-center sm:justify-between">
            {modoEdicao && produtoEdicao && onSolicitarRemocao ? (
              <button
                type="button"
                disabled={salvando}
                onClick={() => {
                  onFechar();
                  onSolicitarRemocao(produtoEdicao);
                }}
                data-testid="modal-remover-produto-btn"
                className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#B53A22]/30 bg-[#FCE8E4]/75 px-4 text-xs font-semibold text-[#9A2F1B] transition-colors hover:bg-[#FCE8E4] disabled:opacity-55 sm:w-auto"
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
                className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-4 text-xs font-semibold text-[#4A3228] hover:bg-[#EDE0D1] sm:w-auto"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvando}
                data-testid="novo-produto-submit-btn"
                className="flex min-h-[48px] w-full touch-manipulation items-center justify-center gap-2 rounded-xl bg-[#4A3228] px-5 text-xs font-semibold text-[#FAF4EC] hover:bg-[#3D281E] disabled:opacity-55 sm:min-h-[44px] sm:w-auto"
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
