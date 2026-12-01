import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  History,
  Loader2,
} from 'lucide-react';
import { useBakery } from '../context/BakeryContext.tsx';
import { ProductIcon } from '../components/ui/ProductIcon.tsx';
import { classificarStatusVitrine } from '../domain/vitraEngine.ts';
import type { RegistroInventarioDiario } from '../types/bakery.ts';
import { dataLocalIso, formatarDataHoraBr } from '../utils/dataLocal.ts';

type TurnoContagem = 'abertura' | 'troca_turno' | 'fechamento';

const LABEL_TURNO: Record<TurnoContagem, string> = {
  abertura: 'Abertura',
  troca_turno: 'Troca de Turno',
  fechamento: 'Fechamento',
};

export function InventarioDiarioView() {
  const {
    estado,
    ultimasConferencias,
    carregandoVitrine,
    salvandoContagemLote,
    salvarContagemVitrine,
  } = useBakery();

  const [dataReferencia, setDataReferencia] = useState<string>(() =>
    dataLocalIso()
  );
  const [turno, setTurno] = useState<TurnoContagem>('troca_turno');
  const produtoEmFocoRef = useRef<string | null>(null);
  const saldosSincronizadosRef = useRef<Record<string, number>>({});

  const [contagens, setContagens] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const p of estado.produtos) {
      map[p.id] = String(p.quantidadeAtual);
    }
    return map;
  });

  useEffect(() => {
    setContagens((prev) => {
      let alterou = false;
      const next = { ...prev };

      for (const p of estado.produtos) {
        const saldoAnterior = saldosSincronizadosRef.current[p.id];
        const saldoMudouRemotamente = saldoAnterior !== p.quantidadeAtual;
        saldosSincronizadosRef.current[p.id] = p.quantidadeAtual;

        const estaComFocoAtivo =
          produtoEmFocoRef.current === p.id ||
          (typeof document !== 'undefined' &&
            document.activeElement?.id === `cnt-input-${p.id}`);

        const novoTexto = String(p.quantidadeAtual);

        if (next[p.id] === undefined) {
          next[p.id] = novoTexto;
          alterou = true;
        } else if (
          saldoMudouRemotamente &&
          !estaComFocoAtivo &&
          next[p.id] !== novoTexto
        ) {
          next[p.id] = novoTexto;
          alterou = true;
        }
      }

      return alterou ? next : prev;
    });
  }, [estado.produtos]);

  const [ultimaContagem, setUltimaContagem] =
    useState<RegistroInventarioDiario | null>(null);

  const handleSalvar = async (e: FormEvent) => {
    e.preventDefault();
    if (salvandoContagemLote || estado.produtos.length === 0) return;

    const contagensNumericas: Record<string, number> = {};
    for (const p of estado.produtos) {
      const parsed = Number.parseInt(contagens[p.id] ?? '', 10);
      contagensNumericas[p.id] =
        Number.isFinite(parsed) && parsed >= 0 ? parsed : p.quantidadeAtual;
    }

    const res = await salvarContagemVitrine({
      dataReferencia,
      turno,
      contagensPorProduto: contagensNumericas,
    });

    if (res.ok && res.dados) {
      setUltimaContagem(res.dados);
    }
  };

  return (
    <section
      aria-labelledby="contagem-heading"
      data-testid="contagem-digitada-view"
      className="space-y-5"
    >
      {/* Cabeçalho direto */}
      <div className="flex flex-col gap-1">
        <h1
          id="contagem-heading"
          className="font-display text-2xl font-bold tracking-tight text-[#2C1E18]"
        >
          Contagem Digitada da Vitrine
        </h1>
        <p className="text-sm text-[#6E584C]">
          Digite a quantidade física de cada item da vitrine e salve tudo de uma
          vez.
        </p>
      </div>

      {carregandoVitrine && estado.produtos.length === 0 ? (
        <div
          role="status"
          aria-live="polite"
          className="flex min-h-[180px] flex-col items-center justify-center gap-3 rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] p-8 text-center shadow-vitra"
        >
          <Loader2 className="h-6 w-6 animate-spin text-[#C86D51]" />
          <p className="text-sm font-medium text-[#6E584C]">
            Carregando produtos da vitrine...
          </p>
        </div>
      ) : (
        <form
          onSubmit={(e) => void handleSalvar(e)}
          data-testid="contagem-form"
          className="space-y-4"
        >
          {/* Data e Turno */}
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] p-4 shadow-vitra sm:grid-cols-2">
            <div>
              <label
                htmlFor="cnt-data"
                className="mb-1 block text-xs font-semibold text-[#4A3228]"
              >
                Data da contagem
              </label>
              <input
                id="cnt-data"
                type="date"
                required
                disabled={salvandoContagemLote}
                value={dataReferencia}
                onChange={(e) => setDataReferencia(e.target.value)}
                className="h-11 min-h-[44px] w-full rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3 font-mono text-base font-semibold text-[#2C1E18] focus:border-[#4A3228] focus:bg-[#FBF6EF] focus:outline-none disabled:opacity-60"
              />
            </div>

            <div>
              <label
                htmlFor="cnt-turno"
                className="mb-1 block text-xs font-semibold text-[#4A3228]"
              >
                Momento da contagem
              </label>
              <select
                id="cnt-turno"
                data-testid="cnt-turno-select"
                disabled={salvandoContagemLote}
                value={turno}
                onChange={(e) => setTurno(e.target.value as TurnoContagem)}
                className="h-11 min-h-[44px] w-full rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3 text-base font-medium text-[#2C1E18] focus:border-[#4A3228] focus:bg-[#FBF6EF] focus:outline-none disabled:opacity-60"
              >
                <option value="abertura">Abertura</option>
                <option value="troca_turno">Troca de Turno</option>
                <option value="fechamento">Fechamento</option>
              </select>
            </div>
          </div>

          {/* Grade de Inputs Numéricos Diretos (Celular: 1 col | Tablet: 2 cols | Desktop: 3 cols) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
            {estado.produtos.map((produto) => {
              const rawVal =
                contagens[produto.id] ?? String(produto.quantidadeAtual);
              const numVal = Number.parseInt(rawVal, 10);
              const qtdSegura =
                Number.isFinite(numVal) && numVal >= 0 ? numVal : 0;
              const statusPrevisto = classificarStatusVitrine(
                qtdSegura,
                produto.estoqueMinimo,
                produto.estoqueIdeal
              );
              const isCritico = statusPrevisto === 'critico';
              const isAtencao = statusPrevisto === 'atencao';
              const isTerceirizado =
                produto.origem === 'terceirizado' ||
                produto.categoria === 'salgados';

              return (
                <div
                  key={produto.id}
                  data-testid={`contagem-row-${produto.id}`}
                  className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 shadow-vitra ${
                    isCritico
                      ? 'border-[#B53A22]/40 bg-[#FCE8E4]/70'
                      : isAtencao
                      ? 'border-[#B45309]/35 bg-[#FBF0D9]/65'
                      : 'border-[#DFD2C2] bg-[#FBF6EF]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE0D1] text-[#4A3228]">
                        <ProductIcon
                          icone={produto.icone}
                          className="h-5 w-5"
                        />
                      </div>
                      <div className="min-w-0">
                        <h2 className="font-display text-base font-bold leading-snug text-[#2C1E18]">
                          {produto.nome}
                        </h2>
                        <p className="text-xs text-[#6E584C] tabular-nums">
                          Mín: {produto.estoqueMinimo} {produto.unidade}
                          {isTerceirizado ? ' · Terceirizado' : ''}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`inline-flex shrink-0 items-center gap-1 text-xs font-bold ${
                        isCritico
                          ? 'text-[#B53A22]'
                          : isAtencao
                          ? 'text-[#B45309]'
                          : 'text-[#4E7A58]'
                      }`}
                    >
                      {isCritico || isAtencao ? (
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>
                        {qtdSegura === 0
                          ? 'Zerado'
                          : isCritico
                          ? 'Crítico'
                          : isAtencao
                          ? 'Atenção'
                          : 'Abastecido'}
                      </span>
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3 border-t border-[#DFD2C2]/70 pt-2.5">
                    <label
                      htmlFor={`cnt-input-${produto.id}`}
                      className="text-xs font-semibold text-[#4A3228]"
                    >
                      Quantidade ({produto.unidade}):
                    </label>
                    <input
                      id={`cnt-input-${produto.id}`}
                      data-testid={`cnt-input-${produto.id}`}
                      type="number"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      min="0"
                      disabled={salvandoContagemLote}
                      value={rawVal}
                      onFocus={() => {
                        produtoEmFocoRef.current = produto.id;
                      }}
                      onBlur={(e) => {
                        if (produtoEmFocoRef.current === produto.id) {
                          produtoEmFocoRef.current = null;
                        }
                        if (e.target.value.trim() === '') {
                          setContagens((prev) => ({
                            ...prev,
                            [produto.id]: String(produto.quantidadeAtual),
                          }));
                        }
                      }}
                      onChange={(e) =>
                        setContagens((prev) => ({
                          ...prev,
                          [produto.id]: e.target.value,
                        }))
                      }
                      className="h-11 min-h-[44px] w-28 rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3 text-center font-mono text-base font-bold tabular-nums text-[#2C1E18] focus:border-[#4A3228] focus:bg-[#FBF6EF] focus:outline-none disabled:opacity-60 md:text-lg"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="submit"
            disabled={salvandoContagemLote || estado.produtos.length === 0}
            data-testid="salvar-contagem-btn"
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-[#4A3228] px-4 py-3.5 text-center text-sm font-semibold text-[#FAF4EC] shadow-vitra transition-colors hover:bg-[#3D281E] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {salvandoContagemLote ? (
              <>
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                <span>Sincronizando contagem...</span>
              </>
            ) : (
              <>
                <ClipboardCheck className="h-4 w-4 shrink-0" />
                <span>Salvar Contagem da Vitrine</span>
              </>
            )}
          </button>
        </form>
      )}

      {ultimaContagem && (
        <div
          data-testid="contagem-resumo"
          className="flex items-start gap-2.5 rounded-2xl border border-[#4E7A58]/40 bg-[#E7F2EA] p-4 text-xs font-semibold text-[#2A4C32] shadow-vitra"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="min-w-0 space-y-1">
            <p>
              Contagem registrada em{' '}
              <span className="font-mono">
                {formatarDataHoraBr(ultimaContagem.registradoEm)}
              </span>{' '}
              · {ultimaContagem.responsavel} · {LABEL_TURNO[ultimaContagem.turno]}{' '}
              · {ultimaContagem.itens.length}{' '}
              {ultimaContagem.itens.length === 1
                ? 'item sincronizado'
                : 'itens sincronizados'}
              .
            </p>
            <p className="font-normal leading-relaxed text-[#3B6244]">
              {ultimaContagem.itens
                .map((item) => `${item.produtoNome}: ${item.contagemFisica}`)
                .join(' · ')}
            </p>
          </div>
        </div>
      )}

      <div
        data-testid="ultimas-contagens-section"
        className="rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] p-4 shadow-vitra sm:p-5"
      >
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 shrink-0 text-[#C86D51]" />
          <h2 className="font-display text-base font-bold text-[#2C1E18]">
            Últimas Contagens ({ultimasConferencias.length})
          </h2>
        </div>

        {ultimasConferencias.length === 0 ? (
          <p className="mt-3 text-xs text-[#6E584C]">
            Nenhuma contagem registrada no banco ainda.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-[#DFD2C2]">
            {ultimasConferencias.slice(0, 15).map((conf) => (
              <div
                key={conf.id}
                data-testid={`historico-conferencia-${conf.id}`}
                className="space-y-1 py-3 text-xs first:pt-1 last:pb-0"
              >
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <p className="font-mono font-semibold tabular-nums text-[#2C1E18]">
                    {formatarDataHoraBr(conf.criadoEm)}
                  </p>
                  <span className="font-semibold text-[#4A3228]">
                    {conf.responsavelNome} · {conf.totalItens}{' '}
                    {conf.totalItens === 1 ? 'item' : 'itens'}
                  </span>
                </div>
                <p className="leading-relaxed text-[#6E584C]">
                  {conf.resumoItens}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
