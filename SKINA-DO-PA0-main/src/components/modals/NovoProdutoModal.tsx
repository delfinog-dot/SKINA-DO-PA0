import { useState } from 'react';
import type { FormEvent } from 'react';
import { Loader2, PackagePlus, X } from 'lucide-react';
import type { NovoProdutoManualParams } from '../../context/BakeryContext.tsx';
import type {
  CategoriaProdutoVitrine,
  UnidadeVitrine,
} from '../../types/bakery.ts';
import type { OrigemProdutoDb } from '../../types/database.ts';

interface NovoProdutoModalProps {
  aberto: boolean;
  onFechar: () => void;
  onCadastrar: (
    params: NovoProdutoManualParams
  ) => Promise<{ ok: boolean; erro?: string }> | { ok: boolean; erro?: string };
}

export function NovoProdutoModal({
  aberto,
  onFechar,
  onCadastrar,
}: NovoProdutoModalProps) {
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
    setSalvando(true);

    try {
      const res = await onCadastrar({
        nome,
        categoria,
        origemProduto,
        codigoPdv,
        unidade,
        saldoInicial: Number.parseInt(saldoInicial, 10) || 0,
        estoqueMinimo: Number.parseInt(estoqueMinimo, 10) || 0,
        estoqueIdeal: Number.parseInt(estoqueIdeal, 10) || 1,
        capacidadeBandeja: Number.parseInt(capacidadeBandeja, 10) || 1,
      });

      if (!res.ok) {
        setErro(res.erro ?? 'Não foi possível cadastrar o produto.');
        return;
      }

      resetarEFechar();
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="novo-produto-titulo"
      data-testid="novo-produto-modal"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#2C1E18]/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-[#DFD2C2] bg-[#FBF6EF] p-4 shadow-vitra-lg sm:rounded-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-[#DFD2C2] pb-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#4A3228] text-[#FAF4EC]">
              <PackagePlus className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="novo-produto-titulo"
                className="font-display text-lg font-bold text-[#2C1E18]"
              >
                Novo Produto na Vitrine
              </h2>
              <p className="text-xs text-[#6E584C]">
                Cadastre um item para acompanhamento de contagem e alertas.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={resetarEFechar}
            disabled={salvando}
            aria-label="Fechar cadastro de produto"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#6E584C] hover:bg-[#EDE0D1]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          {erro && (
            <div
              role="alert"
              data-testid="novo-produto-erro"
              className="rounded-xl border border-[#B53A22]/40 bg-[#FCE8E4] px-3.5 py-2.5 text-xs font-semibold text-[#9A2F1B]"
            >
              {erro}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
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
                className="min-h-[44px] w-full rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3.5 text-sm font-medium text-[#2C1E18] focus:border-[#4A3228] focus:bg-[#FBF6EF] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="np-categoria"
                className="mb-1 block text-xs font-semibold text-[#4A3228]"
              >
                Setor
              </label>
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
                className="min-h-[44px] w-full rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3 text-sm font-medium text-[#2C1E18]"
              >
                <option value="forno">Panificação & Forno</option>
                <option value="salgados">Salgados (Terceirizado)</option>
                <option value="confeitaria">Confeitaria & Bolos</option>
                <option value="bebidas">Bebidas</option>
                <option value="subprodutos">Outros</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="np-origem"
                className="mb-1 block text-xs font-semibold text-[#4A3228]"
              >
                Origem
              </label>
              <select
                id="np-origem"
                disabled={salvando || categoria === 'salgados'}
                value={categoria === 'salgados' ? 'terceirizado' : origemProduto}
                onChange={(e) =>
                  setOrigemProduto(e.target.value as OrigemProdutoDb)
                }
                className="min-h-[44px] w-full rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3 text-sm font-medium text-[#2C1E18] disabled:opacity-65"
              >
                <option value="producao_propria">Produção Própria</option>
                <option value="terceirizado">Terceirizado</option>
                <option value="revenda">Revenda</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="np-unidade"
                className="mb-1 block text-xs font-semibold text-[#4A3228]"
              >
                Unidade
              </label>
              <select
                id="np-unidade"
                disabled={salvando}
                value={unidade}
                onChange={(e) => setUnidade(e.target.value as UnidadeVitrine)}
                className="min-h-[44px] w-full rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3 text-sm font-medium text-[#2C1E18]"
              >
                <option value="un">Unidade (un)</option>
                <option value="bdj">Bandeja (bdj)</option>
              </select>
            </div>

            <div>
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
                className="min-h-[44px] w-full rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3.5 font-mono text-sm font-semibold text-[#2C1E18]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label
                htmlFor="np-saldo"
                className="mb-1 block text-xs font-semibold text-[#4A3228]"
              >
                Saldo atual
              </label>
              <input
                id="np-saldo"
                data-testid="novo-produto-saldo-input"
                type="number"
                inputMode="numeric"
                min="0"
                required
                disabled={salvando}
                value={saldoInicial}
                onChange={(e) => setSaldoInicial(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3 font-mono text-base font-bold text-[#2C1E18]"
              />
            </div>

            <div>
              <label
                htmlFor="np-minimo"
                className="mb-1 block text-xs font-semibold text-[#4A3228]"
              >
                Mínimo (alerta)
              </label>
              <input
                id="np-minimo"
                data-testid="novo-produto-minimo-input"
                type="number"
                inputMode="numeric"
                min="0"
                required
                disabled={salvando}
                value={estoqueMinimo}
                onChange={(e) => setEstoqueMinimo(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3 font-mono text-base font-bold text-[#2C1E18]"
              />
            </div>

            <div>
              <label
                htmlFor="np-ideal"
                className="mb-1 block text-xs font-semibold text-[#4A3228]"
              >
                Meta ideal
              </label>
              <input
                id="np-ideal"
                data-testid="novo-produto-ideal-input"
                type="number"
                inputMode="numeric"
                min="1"
                required
                disabled={salvando}
                value={estoqueIdeal}
                onChange={(e) => setEstoqueIdeal(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3 font-mono text-base font-bold text-[#2C1E18]"
              />
            </div>

            <div>
              <label
                htmlFor="np-cap"
                className="mb-1 block text-xs font-semibold text-[#4A3228]"
              >
                Capacidade bandeja
              </label>
              <input
                id="np-cap"
                type="number"
                inputMode="numeric"
                min="1"
                required
                disabled={salvando}
                value={capacidadeBandeja}
                onChange={(e) => setCapacidadeBandeja(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3 font-mono text-base font-bold text-[#2C1E18]"
              />
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-[#DFD2C2] pt-3 sm:flex-row sm:justify-end">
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
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#4A3228] px-5 text-xs font-semibold text-[#FAF4EC] hover:bg-[#3D281E] disabled:opacity-55 sm:w-auto"
            >
              {salvando ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
              ) : (
                <PackagePlus className="h-4 w-4 shrink-0" />
              )}
              <span>{salvando ? 'Salvando...' : 'Salvar na Vitrine'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
