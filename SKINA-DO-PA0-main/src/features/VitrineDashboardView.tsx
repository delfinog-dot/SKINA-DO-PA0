import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertTriangle,
  BellRing,
  Check,
  CheckCircle2,
  Loader2,
  PackagePlus,
  Plus,
  ShoppingBag,
} from 'lucide-react';
import { useBakery } from '../context/BakeryContext.tsx';
import type { ResultadoOperacaoVitrine } from '../context/BakeryContext.tsx';
import { ProductIcon } from '../components/ui/ProductIcon.tsx';
import { NovoProdutoModal } from '../components/modals/NovoProdutoModal.tsx';
import {
  ROTULO_SETOR_VITRINE,
  calcularQuantidadeSugeridaReposicao,
} from '../domain/vitraEngine.ts';
import type {
  CategoriaProdutoVitrine,
  ItemVitrineView,
  StatusVitrine,
} from '../types/bakery.ts';
import type { NivelAlertaDb } from '../types/database.ts';

type FiltroStatus = 'todos' | StatusVitrine;
type FiltroCategoria = 'todas' | CategoriaProdutoVitrine;

const LABEL_CATEGORIA: Record<CategoriaProdutoVitrine, string> =
  ROTULO_SETOR_VITRINE;

interface CardProdutoProps {
  item: ItemVitrineView;
  emOperacao: boolean;
  onAtualizarQuantidade: (
    produtoId: string,
    qtd: number
  ) => Promise<ResultadoOperacaoVitrine>;
  onRepor: (
    produtoId: string,
    quantidade: number
  ) => Promise<ResultadoOperacaoVitrine>;
  onSolicitar: (
    produtoId: string,
    nivel?: NivelAlertaDb
  ) => Promise<ResultadoOperacaoVitrine>;
}

function CardProdutoVitrine({
  item,
  emOperacao,
  onAtualizarQuantidade,
  onRepor,
  onSolicitar,
}: CardProdutoProps) {
  const sugestaoReposicao = calcularQuantidadeSugeridaReposicao(item);

  const inputContagemRef = useRef<HTMLInputElement | null>(null);
  const inputReporRef = useRef<HTMLInputElement | null>(null);
  const emFocoContagemRef = useRef<boolean>(false);
  const emFocoReporRef = useRef<boolean>(false);

  const [valorDigitado, setValorDigitado] = useState<string>(
    String(item.quantidadeAtual)
  );
  const [qtdReporDigitada, setQtdReporDigitada] = useState<string>(
    String(sugestaoReposicao)
  );
  const [acaoAtiva, setAcaoAtiva] = useState<
    'salvar' | 'repor' | 'solicitar' | 'sem_reserva' | null
  >(null);

  useEffect(() => {
    const estaComFocoAtivo =
      emFocoContagemRef.current ||
      (typeof document !== 'undefined' &&
        inputContagemRef.current !== null &&
        document.activeElement === inputContagemRef.current);

    if (!estaComFocoAtivo) {
      setValorDigitado(String(item.quantidadeAtual));
    }
  }, [item.quantidadeAtual, item.atualizadoEm]);

  useEffect(() => {
    const estaComFocoRepor =
      emFocoReporRef.current ||
      (typeof document !== 'undefined' &&
        inputReporRef.current !== null &&
        document.activeElement === inputReporRef.current);

    if (!estaComFocoRepor) {
      setQtdReporDigitada(String(sugestaoReposicao));
    }
  }, [sugestaoReposicao, item.quantidadeAtual]);

  const isCritico = item.status === 'critico';
  const isZerado = item.quantidadeAtual === 0;
  const isAtencao = item.status === 'atencao';
  const isTerceirizado =
    item.origem === 'terceirizado' || item.categoria === 'salgados';
  const isRevenda =
    !isTerceirizado &&
    (item.origem === 'revenda' ||
      item.categoria === 'bebidas' ||
      item.categoria === 'frios');
  const rotuloOrigem = isTerceirizado
    ? 'Terceirizado'
    : isRevenda
    ? 'Revenda'
    : 'Produção própria';

  const estaEmAlerta = isCritico || item.solicitacaoReposicaoAberta;
  const qtdProximaAcao = Math.max(1, item.estoqueIdeal - item.quantidadeAtual);

  const valorNumerico = Number.parseInt(valorDigitado, 10);
  const foiAlterado =
    Number.isFinite(valorNumerico) &&
    valorNumerico >= 0 &&
    valorNumerico !== item.quantidadeAtual;

  const qtdReporNum = Number.parseInt(qtdReporDigitada, 10);
  const qtdReporValida = Number.isFinite(qtdReporNum) && qtdReporNum > 0;

  const bloqueado = emOperacao || acaoAtiva !== null;

  const handleSalvarDigitado = async (e: FormEvent) => {
    e.preventDefault();
    if (bloqueado || !Number.isFinite(valorNumerico) || valorNumerico < 0) {
      return;
    }
    setAcaoAtiva('salvar');
    try {
      const res = await onAtualizarQuantidade(item.id, valorNumerico);
      if (!res.ok) {
        setValorDigitado(String(item.quantidadeAtual));
      }
    } finally {
      setAcaoAtiva(null);
    }
  };

  const handleConfirmarReposicao = async (e: FormEvent) => {
    e.preventDefault();
    if (bloqueado || !qtdReporValida) return;
    setAcaoAtiva('repor');
    try {
      await onRepor(item.id, qtdReporNum);
    } finally {
      setAcaoAtiva(null);
    }
  };

  const handleSolicitar = async () => {
    if (bloqueado) return;
    setAcaoAtiva('solicitar');
    try {
      await onSolicitar(item.id, 'atencao');
    } finally {
      setAcaoAtiva(null);
    }
  };

  const handleSolicitarSemReserva = async () => {
    if (bloqueado) return;
    setAcaoAtiva('sem_reserva');
    try {
      await onSolicitar(item.id, 'critico');
    } finally {
      setAcaoAtiva(null);
    }
  };

  return (
    <article
      data-testid={`vitrine-card-${item.id}`}
      data-status={item.status}
      className={`flex w-full max-w-full min-w-0 flex-col justify-between overflow-hidden rounded-2xl border p-4 shadow-vitra transition-colors ${
        isCritico
          ? 'border-[#B53A22]/45 bg-[#FCE8E4]/75'
          : isAtencao
          ? 'border-[#B45309]/35 bg-[#FBF0D9]/70'
          : 'border-[#DFD2C2] bg-[#FBF6EF]'
      }`}
    >
      <div className="min-w-0 space-y-3">
        {/* Topo do card: ícone + nome + categoria + origem + status visual objetivo */}
        <div className="flex min-w-0 items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                isCritico
                  ? 'bg-[#B53A22]/15 text-[#B53A22]'
                  : isAtencao
                  ? 'bg-[#B45309]/15 text-[#B45309]'
                  : 'bg-[#E7F2EA] text-[#4E7A58]'
              }`}
            >
              <ProductIcon icone={item.icone} className="h-6 w-6" />
            </div>

            <div className="min-w-0 flex-1">
              <h2 className="font-display text-base font-bold leading-snug break-words text-[#2C1E18]">
                {item.nome}
              </h2>
              <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-[#6E584C] tabular-nums">
                <span className="break-words">
                  {LABEL_CATEGORIA[item.categoria]}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  data-testid={`origem-badge-${item.id}`}
                  className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                    isTerceirizado
                      ? 'bg-[#C86D51]/15 text-[#8F3A20]'
                      : isRevenda
                      ? 'bg-[#EDE0D1] text-[#3D281E]'
                      : 'bg-[#E7F2EA] text-[#2A4C32]'
                  }`}
                >
                  {rotuloOrigem}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Mín:{' '}
                  <strong className="font-semibold text-[#4A3228]">
                    {item.estoqueMinimo} {item.unidade}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          <div
            data-testid={`status-badge-${item.id}`}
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
            <span className="whitespace-nowrap">
              {isZerado
                ? 'Zerado'
                : isCritico
                ? 'Crítico'
                : isAtencao
                ? 'Atenção'
                : 'Abastecido'}
            </span>
          </div>
        </div>

        {/* Barra de ocupação da vitrine + indicação da próxima ação */}
        <div className="min-w-0 space-y-1.5">
          <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-xs text-[#6E584C] tabular-nums">
            <span>
              Na vitrine:{' '}
              <strong
                data-testid={`saldo-vitrine-${item.id}`}
                className="font-mono text-sm font-bold text-[#2C1E18]"
              >
                {item.quantidadeAtual} {item.unidade}
              </strong>
            </span>
            <span>
              {item.faltanteParaIdeal > 0
                ? `Meta: ${item.estoqueIdeal} ${item.unidade}`
                : `Vitrine cheia (${item.estoqueIdeal} ${item.unidade})`}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#E8DCCE]">
            <div
              className={`h-full rounded-full transition-all ${
                isCritico
                  ? 'bg-[#B53A22]'
                  : isAtencao
                  ? 'bg-[#B45309]'
                  : 'bg-[#4E7A58]'
              }`}
              style={{ width: `${item.percentualOcupacao}%` }}
            />
          </div>

          {estaEmAlerta && (
            <div
              data-testid={`proxima-acao-${item.id}`}
              className={`mt-1.5 flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                item.tipoAcaoReposicao === 'pedir_compra'
                  ? 'border border-[#C86D51]/35 bg-[#C86D51]/15 text-[#8F3A20]'
                  : 'border border-[#3D281E]/20 bg-[#EDE0D1]/80 text-[#3D281E]'
              }`}
            >
              <span>Próxima ação:</span>
              <span className="font-mono font-bold tabular-nums">
                {item.tipoAcaoReposicao === 'pedir_compra'
                  ? `Pedir ${qtdProximaAcao} ${item.unidade}`
                  : `Retirar ${qtdProximaAcao} ${item.unidade}`}
              </span>
            </div>
          )}
        </div>

        {/* Contagem Digitada direta (sem botões + e -) */}
        <form
          onSubmit={(e) => void handleSalvarDigitado(e)}
          className="min-w-0 border-t border-[#DFD2C2]/80 pt-3"
        >
          <div className="flex min-w-0 items-end gap-2">
            <div className="min-w-0 flex-1">
              <label
                htmlFor={`qtd-vitrine-${item.id}`}
                className="mb-1 block truncate text-xs font-semibold text-[#4A3228]"
              >
                Contagem atual ({item.unidade})
              </label>
              <input
                ref={inputContagemRef}
                id={`qtd-vitrine-${item.id}`}
                data-testid={`vitrine-input-${item.id}`}
                type="number"
                inputMode="numeric"
                pattern="[0-9]*"
                min="0"
                disabled={bloqueado}
                value={valorDigitado}
                onFocus={() => {
                  emFocoContagemRef.current = true;
                }}
                onBlur={(e) => {
                  emFocoContagemRef.current = false;
                  if (e.target.value.trim() === '') {
                    setValorDigitado(String(item.quantidadeAtual));
                  }
                }}
                onChange={(e) => setValorDigitado(e.target.value)}
                className="h-11 min-h-[44px] w-full max-w-full min-w-0 rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3 font-mono text-base font-bold tabular-nums text-[#2C1E18] focus:border-[#4A3228] focus:bg-[#FBF6EF] focus:outline-none disabled:opacity-60 md:text-lg"
              />
            </div>

            <button
              type="submit"
              disabled={bloqueado || !foiAlterado}
              data-testid={`vitrine-save-btn-${item.id}`}
              className="flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3.5 text-xs font-semibold text-[#2C1E18] transition-colors hover:bg-[#E8DCCE] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {acaoAtiva === 'salvar' ? (
                <>
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#4A3228]" />
                  <span>Salvando...</span>
                </>
              ) : (
                <>
                  <Check className="h-4 w-4 shrink-0 text-[#4E7A58]" />
                  <span>Salvar</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Reposição rápida com quantidade editável + sinalização de falta */}
      <div className="mt-3 min-w-0 space-y-2 border-t border-[#DFD2C2]/70 pt-3">
        <form
          onSubmit={(e) => void handleConfirmarReposicao(e)}
          className="flex min-w-0 items-end gap-2"
        >
          <div className="w-20 shrink-0 sm:w-24">
            <label
              htmlFor={`repor-qtd-${item.id}`}
              className="mb-1 block truncate text-[11px] font-semibold text-[#4A3228]"
            >
              Repor ({item.unidade})
            </label>
            <input
              ref={inputReporRef}
              id={`repor-qtd-${item.id}`}
              data-testid={`vitrine-repor-input-${item.id}`}
              type="number"
              inputMode="numeric"
              pattern="[0-9]*"
              min="1"
              disabled={bloqueado}
              value={qtdReporDigitada}
              onFocus={() => {
                emFocoReporRef.current = true;
              }}
              onBlur={(e) => {
                emFocoReporRef.current = false;
                if (e.target.value.trim() === '') {
                  setQtdReporDigitada(String(sugestaoReposicao));
                }
              }}
              onChange={(e) => setQtdReporDigitada(e.target.value)}
              className="h-11 min-h-[44px] w-full max-w-full min-w-0 rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-2 text-center font-mono text-base font-bold tabular-nums text-[#2C1E18] focus:border-[#4A3228] focus:bg-[#FBF6EF] focus:outline-none disabled:opacity-60 sm:px-2.5"
            />
          </div>

          <button
            type="submit"
            disabled={bloqueado || !qtdReporValida}
            data-testid={`vitrine-repor-btn-${item.id}`}
            className="flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#4A3228] px-3 py-2 text-center text-xs font-semibold leading-tight text-[#FAF4EC] transition-colors hover:bg-[#3D281E] disabled:cursor-not-allowed disabled:opacity-45 sm:whitespace-nowrap"
          >
            {acaoAtiva === 'repor' || (emOperacao && acaoAtiva === null) ? (
              <>
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                <span>Repondo...</span>
              </>
            ) : (
              <>
                <PackagePlus className="h-4 w-4 shrink-0" />
                <span className="min-w-0 break-words">Confirmar Reposição</span>
              </>
            )}
          </button>
        </form>

        {!isCritico && (
          <button
            type="button"
            disabled={bloqueado}
            onClick={() => void handleSolicitar()}
            data-testid={`vitrine-solicitar-btn-${item.id}`}
            className={`flex min-h-[44px] w-full min-w-0 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-center text-xs font-semibold leading-tight transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
              item.solicitacaoReposicaoAberta
                ? 'border border-[#B53A22]/35 bg-[#FCE8E4] text-[#9A2F1B]'
                : 'border border-[#DFD2C2] bg-[#F5ECE2] text-[#4A3228] hover:bg-[#EDE0D1]'
            }`}
          >
            {acaoAtiva === 'solicitar' ? (
              <>
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                <span>Sinalizando...</span>
              </>
            ) : (
              <>
                <BellRing className="h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0 break-words">
                  {item.solicitacaoReposicaoAberta
                    ? 'Reposição Solicitada'
                    : 'Sinalizar Reposição'}
                </span>
              </>
            )}
          </button>
        )}

        {isRevenda && item.quantidadeAtual > 0 && (
          <button
            type="button"
            disabled={bloqueado || item.nivelAlertaAberto === 'critico'}
            onClick={() => void handleSolicitarSemReserva()}
            data-testid={`vitrine-sem-reserva-btn-${item.id}`}
            className={`flex min-h-[44px] w-full min-w-0 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-center text-xs font-semibold leading-tight transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${
              item.nivelAlertaAberto === 'critico'
                ? 'border border-[#C86D51]/45 bg-[#C86D51]/15 text-[#8F3A20]'
                : 'border border-[#C86D51]/40 bg-[#FBF6EF] text-[#9A3F24] hover:bg-[#F5ECE2]'
            }`}
          >
            {acaoAtiva === 'sem_reserva' ? (
              <>
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                <span>Enviando p/ compra...</span>
              </>
            ) : (
              <>
                <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0 break-words">
                  {item.nivelAlertaAberto === 'critico'
                    ? 'Sem reserva (na fila Pedir para Repor)'
                    : 'Sem reserva (pedir compra)'}
                </span>
              </>
            )}
          </button>
        )}
      </div>
    </article>
  );
}

export function VitrineDashboardView() {
  const {
    perfilAtivo,
    carregandoVitrine,
    produtosEmOperacao,
    itensVitrine,
    resumoVitrine,
    cadastrarProdutoManual,
    atualizarQuantidadeDireta,
    reporProduto,
    solicitarReposicao,
  } = useBakery();

  const [filtroStatus, setFiltroStatus] = useState<FiltroStatus>('todos');
  const [filtroCategoria, setFiltroCategoria] =
    useState<FiltroCategoria>('todas');
  const [modalNovoProdutoAberto, setModalNovoProdutoAberto] =
    useState<boolean>(false);

  const itensFiltrados = useMemo(() => {
    return itensVitrine.filter((item) => {
      if (filtroStatus !== 'todos' && item.status !== filtroStatus) {
        return false;
      }
      if (
        filtroCategoria !== 'todas' &&
        item.categoria !== filtroCategoria
      ) {
        return false;
      }
      return true;
    });
  }, [itensVitrine, filtroStatus, filtroCategoria]);

  return (
    <section
      aria-labelledby="vitrine-heading"
      data-testid="vitrine-dashboard-view"
      className="w-full max-w-full min-w-0 space-y-5 overflow-x-hidden"
    >
      {/* Cabeçalho direto ao ponto: Vitrine */}
      <div className="flex w-full max-w-full min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1">
          <h1
            id="vitrine-heading"
            className="font-display text-xl font-bold tracking-tight break-words text-[#2C1E18] sm:text-2xl"
          >
            Vitrine (Frente de Loja)
          </h1>
          <p className="break-words text-sm text-[#6E584C]">
            Acompanhe o saldo atual em tempo real, digite a contagem física ou
            confirme a reposição em poucos toques.
          </p>
        </div>

        {perfilAtivo?.papel === 'gestao' && (
          <button
            type="button"
            onClick={() => setModalNovoProdutoAberto(true)}
            data-testid="open-novo-produto-btn"
            className="flex min-h-[44px] w-full min-w-0 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#4A3228] px-4 py-2.5 text-xs font-semibold text-[#FAF4EC] shadow-vitra transition-colors hover:bg-[#3D281E] sm:w-auto sm:whitespace-nowrap"
          >
            <Plus className="h-4 w-4 shrink-0 text-[#E39A81]" />
            <span>Novo Produto</span>
          </button>
        )}
      </div>

      {/* Cards de Status da Vitrine (Celular: 1 col | Tablet: 2 cols | Desktop: 3 cols) */}
      <div className="grid w-full max-w-full min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
        <div className="min-w-0 rounded-2xl border border-[#B53A22]/30 bg-[#FCE8E4] p-3.5 shadow-vitra">
          <p className="text-xs font-semibold text-[#B53A22]">
            Crítico / Zerado
          </p>
          <p
            data-testid="summary-criticos-count"
            className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#8F2A16]"
          >
            {resumoVitrine.criticos}
          </p>
          <p className="mt-0.5 break-words text-xs leading-tight text-[#9A2F1B]">
            No mínimo ou zerado · repor agora
          </p>
        </div>

        <div className="min-w-0 rounded-2xl border border-[#B45309]/30 bg-[#FBF0D9] p-3.5 shadow-vitra">
          <p className="text-xs font-semibold text-[#B45309]">Atenção</p>
          <p
            data-testid="summary-atencao-count"
            className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#8A3E07]"
          >
            {resumoVitrine.atencao}
          </p>
          <p className="mt-0.5 break-words text-xs leading-tight text-[#92400E]">
            Acompanhar giro na vitrine
          </p>
        </div>

        <div className="min-w-0 rounded-2xl border border-[#4E7A58]/30 bg-[#E7F2EA] p-3.5 shadow-vitra sm:col-span-2 lg:col-span-1">
          <p className="text-xs font-semibold text-[#4E7A58]">Abastecido</p>
          <p
            data-testid="summary-abastecidos-count"
            className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#2A4C32]"
          >
            {resumoVitrine.abastecidos}
          </p>
          <p className="mt-0.5 break-words text-xs leading-tight text-[#3B6244]">
            Vitrine em dia
          </p>
        </div>
      </div>

      {/* Filtros responsivos (Status + Setor) */}
      <div className="flex w-full max-w-full min-w-0 flex-col gap-2.5 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label="Filtrar por situação da vitrine"
          className="grid w-full max-w-full min-w-0 grid-cols-2 gap-1.5 rounded-xl border border-[#DFD2C2] bg-[#FBF6EF] p-1.5 shadow-vitra sm:flex sm:flex-wrap lg:w-auto"
        >
          {(
            [
              { id: 'todos', label: 'Todos' },
              { id: 'critico', label: 'Crítico / Zerado' },
              { id: 'atencao', label: 'Atenção' },
              { id: 'abastecido', label: 'Abastecido' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filtroStatus === tab.id}
              onClick={() => setFiltroStatus(tab.id)}
              className={`flex min-h-[44px] min-w-0 items-center justify-center rounded-lg px-2.5 py-1.5 text-center text-xs font-semibold leading-tight break-words transition-colors sm:flex-1 sm:whitespace-nowrap sm:px-3 lg:flex-initial ${
                filtroStatus === tab.id
                  ? 'bg-[#4A3228] text-[#FAF4EC]'
                  : 'text-[#6E584C] hover:text-[#2C1E18]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div
          role="tablist"
          aria-label="Filtrar por setor"
          className="grid w-full max-w-full min-w-0 grid-cols-2 gap-1.5 rounded-xl border border-[#DFD2C2] bg-[#FBF6EF] p-1.5 shadow-vitra sm:flex sm:flex-wrap lg:w-auto"
        >
          {(
            [
              { id: 'todas', label: 'Todos' },
              { id: 'forno', label: 'Panificação / Cesto' },
              { id: 'salgados', label: 'Estufa Quente (Terceirizados)' },
              { id: 'confeitaria', label: 'Confeitaria / Vitrine Fria' },
              { id: 'bebidas', label: 'Geladeira / Bebidas' },
            ] as const
          ).map((cat, idx) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={filtroCategoria === cat.id}
              onClick={() => setFiltroCategoria(cat.id)}
              className={`flex min-h-[44px] min-w-0 items-center justify-center rounded-lg px-2.5 py-1.5 text-center text-xs font-semibold leading-tight break-words transition-colors sm:flex-1 sm:whitespace-nowrap sm:px-3 lg:flex-initial ${
                idx === 0 ? 'col-span-2 sm:col-span-1' : ''
              } ${
                filtroCategoria === cat.id
                  ? 'bg-[#C86D51] text-[#FAF4EC]'
                  : 'text-[#6E584C] hover:text-[#2C1E18]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Estado de carregamento inicial ou grade de produtos (Celular: 1 col | Tablet: 2 cols | Desktop: 3 cols) */}
      {carregandoVitrine && itensVitrine.length === 0 ? (
        <div
          role="status"
          aria-live="polite"
          data-testid="vitrine-loading-state"
          className="flex min-h-[180px] w-full max-w-full min-w-0 flex-col items-center justify-center gap-3 rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] p-6 text-center shadow-vitra sm:p-8"
        >
          <Loader2 className="h-6 w-6 animate-spin text-[#C86D51]" />
          <p className="break-words text-sm font-medium text-[#6E584C]">
            Carregando produtos e saldos da vitrine...
          </p>
        </div>
      ) : itensFiltrados.length === 0 ? (
        <div className="w-full max-w-full min-w-0 rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] p-6 text-center shadow-vitra sm:p-8">
          <p className="break-words text-sm font-medium text-[#6E584C]">
            Nenhum produto encontrado com os filtros selecionados.
          </p>
        </div>
      ) : (
        <div
          data-testid="vitrine-cards-grid"
          className="grid w-full max-w-full min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3"
        >
          {itensFiltrados.map((item) => (
            <CardProdutoVitrine
              key={item.id}
              item={item}
              emOperacao={Boolean(produtosEmOperacao[item.id])}
              onAtualizarQuantidade={atualizarQuantidadeDireta}
              onRepor={(id, qtd) => reporProduto(id, qtd, 'vitrine')}
              onSolicitar={solicitarReposicao}
            />
          ))}
        </div>
      )}

      <NovoProdutoModal
        aberto={modalNovoProdutoAberto}
        onFechar={() => setModalNovoProdutoAberto(false)}
        onCadastrar={cadastrarProdutoManual}
      />
    </section>
  );
}
