import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  History,
  Loader2,
} from 'lucide-react';
import { useBakery } from '../context/BakeryContext.tsx';
import { bloquearTeclasNaoInteiras } from '../utils/a11yHooks.ts';
import { ProductIcon } from '../components/ui/ProductIcon.tsx';
import {
  LIMITE_MAXIMO_QUANTIDADE_VITRINE,
  MENSAGEM_LIMITE_MAXIMO_CONTAGEM,
  classificarStatusVitrine,
  consolidarHistoricoPorDiaETurnos,
  contarConferenciasPorPeriodo,
  escolherFiltroPeriodoParaData,
  filtrarApenasConferenciasFormaisDeTurno,
  filtrarConferenciasPorPeriodo,
  sincronizarDataReferenciaNaViradaDoDia,
  validarQuantidadeContagemVitrine,
  vincularTurnosConhecidosConferencias,
  type FiltroPeriodoConferencias,
  type TurnoConferenciaVitrine,
} from '../domain/vitraEngine.ts';
import type { RegistroInventarioDiario } from '../types/bakery.ts';
import {
  dataLocalIso,
  formatarDataContagemConfirmacaoBr,
  normalizarDataReferenciaIso,
} from '../utils/dataLocal.ts';

type TurnoContagem = 'abertura' | 'troca_turno' | 'fechamento';

const LABEL_TURNO: Record<TurnoContagem, string> = {
  abertura: 'Abertura',
  troca_turno: 'Troca de Turno',
  fechamento: 'Fechamento',
};

const OPCOES_FILTRO_PERIODO: ReadonlyArray<{
  id: FiltroPeriodoConferencias;
  rotulo: string;
}> = [
  { id: 'hoje', rotulo: 'Hoje' },
  { id: '7dias', rotulo: 'Últimos 7 dias' },
  { id: 'mes', rotulo: 'Último mês' },
  { id: 'todas', rotulo: 'Todas' },
];

const ROTULO_FILTRO_PERIODO: Record<FiltroPeriodoConferencias, string> = {
  hoje: 'Hoje',
  '7dias': 'Últimos 7 dias',
  mes: 'Último mês',
  todas: 'Todas',
};

export function InventarioDiarioView() {
  const {
    estado,
    perfilAtivo,
    ultimasConferencias,
    carregandoVitrine,
    salvandoContagemLote,
    salvarContagemVitrine,
  } = useBakery();

  const [hojeIso, setHojeIso] = useState<string>(() => dataLocalIso());
  const ultimoHojeConhecidoRef = useRef<string>(hojeIso);
  const [dataReferencia, setDataReferencia] = useState<string>(() => hojeIso);
  const [turno, setTurno] = useState<TurnoContagem>('troca_turno');
  const produtoEmFocoRef = useRef<string | null>(null);
  const saldosSincronizadosRef = useRef<Record<string, number>>({});

  // Atualiza automaticamente a data de referência e os filtros na virada da meia-noite ou retorno de foco,
  // preservando data retroativa quando o operador tiver escolhido manualmente um dia anterior.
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

  // Limpa banners transitórios ao alternar entre perfis (ex.: Gestão <-> Balcão)
  useEffect(() => {
    setUltimaContagem(null);
    setErroValidacaoContagem(null);
  }, [perfilAtivo?.id]);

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

  // Separa checkpoints formais de turno (Abertura / Troca de Turno / Fechamento) dos ajustes avulsos de vitrine,
  // mantendo todas as movimentações como base de cálculo real de Delta e Saída observada.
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
      [chave]: !prev[chave],
    }));
  };

  const produtosComErroLimite = useMemo(() => {
    const invalidos: string[] = [];
    for (const p of estado.produtos) {
      const rawVal = contagens[p.id] ?? String(p.quantidadeAtual);
      if (rawVal.trim() === '') continue;
      const validacao = validarQuantidadeContagemVitrine(rawVal);
      if (!validacao.valido) {
        invalidos.push(p.nome);
      }
    }
    return invalidos;
  }, [estado.produtos, contagens]);

  const possuiContagemForaDoLimite = produtosComErroLimite.length > 0;

  const handleSalvar = async (e: FormEvent) => {
    e.preventDefault();
    setErroValidacaoContagem(null);
    if (salvandoContagemLote || estado.produtos.length === 0) return;

    const dataEscolhidaIso = normalizarDataReferenciaIso(dataReferencia);

    const contagensNumericas: Record<string, number> = {};
    for (const p of estado.produtos) {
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
    });

    if (res.ok && res.dados) {
      setUltimaContagem(res.dados);
      setFiltroPeriodo((atual) =>
        escolherFiltroPeriodoParaData(atual, res.dados!.dataReferencia)
      );
    }
  };

  return (
    <section
      aria-labelledby="contagem-heading"
      data-testid="contagem-digitada-view"
      className="w-full max-w-full min-w-0 space-y-4 overflow-x-hidden"
    >
      {/* Cabeçalho direto */}
      <div className="flex min-w-0 items-center justify-between">
        <h1
          id="contagem-heading"
          className="min-w-0 break-words text-lg font-bold tracking-tight text-[#2C1E18] sm:text-xl"
        >
          Contagem Digitada da Vitrine
        </h1>
      </div>

      {carregandoVitrine && estado.produtos.length === 0 ? (
        <div
          role="status"
          aria-live="polite"
          className="flex min-h-[180px] w-full max-w-full min-w-0 flex-col items-center justify-center gap-3 rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] p-6 text-center shadow-vitra sm:p-8"
        >
          <Loader2 className="h-6 w-6 animate-spin text-[#C86D51]" />
          <p className="break-words text-sm font-medium text-[#6E584C]">
            Carregando produtos da vitrine...
          </p>
        </div>
      ) : (
        <form
          onSubmit={(e) => void handleSalvar(e)}
          data-testid="contagem-form"
          className="w-full max-w-full min-w-0 space-y-4"
        >
          {/* Data e Turno */}
          <div className="grid w-full max-w-full min-w-0 grid-cols-1 gap-3 overflow-hidden rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] p-4 shadow-vitra sm:grid-cols-2">
            <div className="w-full max-w-full min-w-0">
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
                max={hojeIso}
                disabled={salvandoContagemLote}
                value={dataReferencia}
                onChange={(e) => setDataReferencia(e.target.value)}
                className="block h-12 min-h-[48px] w-full max-w-full min-w-0 appearance-none rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3.5 text-base font-semibold tabular-nums text-[#2C1E18] focus:border-[#4A3228] focus:bg-[#FBF6EF] focus:outline-none disabled:opacity-60"
              />
            </div>

            <div className="w-full max-w-full min-w-0">
              <label
                htmlFor="cnt-turno"
                className="mb-1 block text-xs font-semibold text-[#4A3228]"
              >
                Momento da contagem
              </label>
              <div className="relative w-full max-w-full min-w-0">
                <select
                  id="cnt-turno"
                  data-testid="cnt-turno-select"
                  disabled={salvandoContagemLote}
                  value={turno}
                  onChange={(e) => setTurno(e.target.value as TurnoContagem)}
                  className="block h-12 min-h-[48px] w-full max-w-full min-w-0 appearance-none rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] pl-3.5 pr-10 text-base font-medium text-[#2C1E18] focus:border-[#4A3228] focus:bg-[#FBF6EF] focus:outline-none disabled:opacity-60"
                >
                  <option value="abertura">Abertura</option>
                  <option value="troca_turno">Troca de Turno</option>
                  <option value="fechamento">Fechamento</option>
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E584C]"
                />
              </div>
            </div>
          </div>

          {/* Grade de Inputs Numéricos Diretos (Celular: 1 col | Tablet: 2 cols | Desktop: 3 cols) */}
          <div className="grid w-full max-w-full min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
            {estado.produtos.map((produto) => {
              const rawVal =
                contagens[produto.id] ?? String(produto.quantidadeAtual);
              const validacaoInput = validarQuantidadeContagemVitrine(rawVal);
              const inputForaDoLimite =
                rawVal.trim() !== '' && !validacaoInput.valido;
              const numVal = Number.parseInt(rawVal, 10);
              const qtdSegura = validacaoInput.valido &&
                validacaoInput.quantidade !== null
                ? validacaoInput.quantidade
                : Number.isFinite(numVal) && numVal >= 0
                ? Math.min(LIMITE_MAXIMO_QUANTIDADE_VITRINE, numVal)
                : 0;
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
                  className={`flex w-full max-w-full min-w-0 flex-col justify-between gap-3 overflow-hidden rounded-2xl border p-4 shadow-vitra ${
                    inputForaDoLimite || isCritico
                      ? 'border-[#B53A22]/40 bg-[#FCE8E4]/70'
                      : isAtencao
                      ? 'border-[#B45309]/35 bg-[#FBF0D9]/65'
                      : 'border-[#DFD2C2] bg-[#FBF6EF]'
                  }`}
                >
                  <div className="flex min-w-0 items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE0D1] text-[#4A3228]">
                        <ProductIcon
                          icone={produto.icone}
                          className="h-5 w-5"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h2 className="text-base font-bold leading-snug break-words text-[#2C1E18]">
                          {produto.nome}
                        </h2>
                        <p className="break-words text-xs text-[#6E584C] tabular-nums">
                          Mín: {produto.estoqueMinimo} {produto.unidade}
                          {isTerceirizado ? ' · Terceirizado' : ''}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`inline-flex shrink-0 items-center gap-1 text-xs font-semibold ${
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
                        {qtdSegura === 0
                          ? 'Zerado'
                          : isCritico
                          ? 'Crítico'
                          : isAtencao
                          ? 'Atenção'
                          : 'OK'}
                      </span>
                    </span>
                  </div>

                  <div className="min-w-0 space-y-1.5 border-t border-[#DFD2C2]/70 pt-2.5">
                    <div className="flex min-w-0 items-center justify-between gap-2.5">
                      <label
                        htmlFor={`cnt-input-${produto.id}`}
                        className="min-w-0 break-words text-xs font-semibold text-[#4A3228]"
                      >
                        Quantidade ({produto.unidade}):
                      </label>
                      <input
                        id={`cnt-input-${produto.id}`}
                        data-testid={`cnt-input-${produto.id}`}
                        type="number"
                        onKeyDown={bloquearTeclasNaoInteiras}
                        inputMode="numeric"
                        pattern="[0-9]*"
                        min={0}
                        max={LIMITE_MAXIMO_QUANTIDADE_VITRINE}
                        step={1}
                        aria-invalid={inputForaDoLimite}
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
                        onChange={(e) => {
                          if (erroValidacaoContagem) {
                            setErroValidacaoContagem(null);
                          }
                          setContagens((prev) => ({
                            ...prev,
                            [produto.id]: e.target.value,
                          }));
                        }}
                        className={`h-12 min-h-[48px] w-24 shrink-0 appearance-none rounded-xl border px-3 text-center text-base font-bold tabular-nums text-[#2C1E18] focus:outline-none disabled:opacity-60 sm:w-28 md:text-lg ${
                          inputForaDoLimite
                            ? 'border-[#B53A22] bg-[#FCE8E4] text-[#7F2312] focus:border-[#B53A22]'
                            : 'border-[#DFD2C2] bg-[#F5ECE2] focus:border-[#4A3228] focus:bg-[#FBF6EF]'
                        }`}
                      />
                    </div>

                    {inputForaDoLimite && (
                      <p
                        role="alert"
                        data-testid={`cnt-erro-${produto.id}`}
                        className="break-words text-right text-[11px] font-semibold text-[#9A2F1B]"
                      >
                        {validacaoInput.acimaDoMaximo
                          ? `Máximo permitido: ${LIMITE_MAXIMO_QUANTIDADE_VITRINE} ${produto.unidade}.`
                          : validacaoInput.erro}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {(possuiContagemForaDoLimite || erroValidacaoContagem) && (
            <div
              role="alert"
              data-testid="contagem-limite-alerta"
              className="flex w-full max-w-full min-w-0 items-center gap-2 rounded-2xl border border-[#B53A22]/40 bg-[#FCE8E4] px-4 py-3 text-xs font-semibold text-[#9A2F1B]"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#B53A22]" />
              <span className="min-w-0 break-words">
                {erroValidacaoContagem ??
                  `Valor acima do limite permitido (0 a ${LIMITE_MAXIMO_QUANTIDADE_VITRINE}) em: ${produtosComErroLimite.join(
                    ', '
                  )}.`}
              </span>
            </div>
          )}

          <button
            type="submit"
            disabled={
              salvandoContagemLote ||
              estado.produtos.length === 0 ||
              possuiContagemForaDoLimite
            }
            data-testid="salvar-contagem-btn"
            className="flex min-h-[44px] w-full max-w-full min-w-0 items-center justify-center gap-2 rounded-2xl bg-[#4A3228] px-4 py-3.5 text-center text-sm font-semibold text-[#FAF4EC] shadow-vitra transition-colors hover:bg-[#3D281E] disabled:cursor-not-allowed disabled:opacity-50"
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
          className="flex w-full max-w-full min-w-0 items-start gap-2.5 overflow-hidden rounded-2xl border border-[#4E7A58]/40 bg-[#E7F2EA] p-4 text-xs font-semibold text-[#2A4C32] shadow-vitra"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="break-words tabular-nums">
              Contagem registrada em{' '}
              <span data-testid="contagem-resumo-data">
                {formatarDataContagemConfirmacaoBr(
                  ultimaContagem.dataReferencia,
                  ultimaContagem.registradoEm
                )}
              </span>{' '}
              · {ultimaContagem.responsavel} ·{' '}
              {LABEL_TURNO[ultimaContagem.turno]} ·{' '}
              {ultimaContagem.itens.length}{' '}
              {ultimaContagem.itens.length === 1
                ? 'item sincronizado'
                : 'itens sincronizados'}
              .
            </p>
            <p className="break-words font-normal leading-relaxed tabular-nums text-[#3B6244]">
              {ultimaContagem.itens
                .map((item) => `${item.produtoNome}: ${item.contagemFisica}`)
                .join(' · ')}
            </p>
          </div>
        </div>
      )}

      <div
        data-testid="ultimas-contagens-section"
        className="w-full max-w-full min-w-0 overflow-hidden rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] p-4 shadow-vitra sm:p-5"
      >
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <History className="h-4 w-4 shrink-0 text-[#C86D51]" />
            <h2 className="text-base font-bold break-words tabular-nums text-[#2C1E18]">
              Últimas Contagens ({conferenciasFiltradas.length})
            </h2>
          </div>

          <span
            data-testid="ultimas-contagens-periodo-resumo"
            className="min-w-0 break-words text-xs font-medium tabular-nums text-[#6E584C]"
          >
            {ROTULO_FILTRO_PERIODO[filtroPeriodo]} · {diasConsolidados.length}{' '}
            {diasConsolidados.length === 1 ? 'dia' : 'dias'} ·{' '}
            {conferenciasFiltradas.length}{' '}
            {conferenciasFiltradas.length === 1
              ? 'checkpoint'
              : 'checkpoints'}
          </span>
        </div>

        <div
          role="group"
          aria-label="Filtrar histórico de contagens por período"
          data-testid="filtros-periodo-contagens"
          className="mt-3 flex w-full max-w-full min-w-0 flex-wrap gap-2"
        >
          {OPCOES_FILTRO_PERIODO.map((opcao) => {
            const ativo = filtroPeriodo === opcao.id;
            const qtdPeriodo = contagensPorPeriodo[opcao.id];
            return (
              <button
                key={opcao.id}
                type="button"
                aria-pressed={ativo}
                data-testid={`filtro-periodo-${opcao.id}`}
                onClick={() => setFiltroPeriodo(opcao.id)}
                className={`inline-flex min-h-[44px] min-w-0 flex-1 basis-[calc(50%-0.25rem)] touch-manipulation items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold tabular-nums transition-colors sm:flex-initial sm:basis-auto sm:px-3 ${
                  ativo
                    ? 'border-[#3D281E] bg-[#4A3228] text-[#FAF4EC] shadow-vitra'
                    : 'border-[#DFD2C2] bg-[#F5ECE2] text-[#4A3228] hover:bg-[#EDE0D1] hover:text-[#2C1E18]'
                }`}
              >
                <span className="break-words">{opcao.rotulo}</span>
                <span
                  className={`inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                    ativo
                      ? 'bg-[#C86D51] text-[#FAF4EC]'
                      : 'bg-[#DFD2C2]/75 text-[#4A3228]'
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
            className="mt-3 flex min-w-0 items-center gap-2 text-xs font-medium text-[#6E584C]"
          >
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#C86D51]" />
            <span className="break-words">
              Sincronizando histórico de contagens...
            </span>
          </div>
        ) : diasConsolidados.length === 0 ? (
          <p className="mt-3 break-words text-xs text-[#6E584C]">
            {ultimasConferencias.length === 0
              ? 'Nenhuma contagem registrada no banco ainda.'
              : `Nenhuma contagem encontrada em "${ROTULO_FILTRO_PERIODO[filtroPeriodo]}".`}
          </p>
        ) : (
          <div className="mt-4 min-w-0 max-w-full space-y-4">
            {diasConsolidados.map((dia) => {
              const fluxoAberto = Boolean(diasFluxoAberto[dia.dataIso]);
              const turnosComRegistro = dia.turnos.filter(
                (t) => t.possuiRegistros
              ).length;

              return (
                <article
                  key={dia.dataIso}
                  data-testid={`grupo-data-${dia.dataIso}`}
                  className="w-full max-w-full min-w-0 space-y-3.5 overflow-hidden rounded-2xl border border-[#E2D5C6] bg-[#F6EFE6]/80 p-3.5 sm:p-4"
                >
                  {/* Cabeçalho Consolidado do Dia */}
                  <div className="flex min-w-0 max-w-full flex-col gap-2 border-b border-[#DFD2C2]/75 pb-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <h3
                        data-testid={`titulo-dia-${dia.dataIso}`}
                        className="break-words text-sm font-bold tracking-tight tabular-nums text-[#2C1E18] sm:text-base"
                      >
                        {dia.rotuloData}
                      </h3>
                      <p className="break-words text-xs tabular-nums text-[#6E584C]">
                        {dia.totalCheckpoints}{' '}
                        {dia.totalCheckpoints === 1
                          ? 'checkpoint realizado'
                          : 'checkpoints realizados'}{' '}
                        · Último às {dia.ultimoHorario}
                      </p>
                    </div>

                    <div
                      data-testid={`responsaveis-dia-${dia.dataIso}`}
                      className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                    >
                      {dia.responsaveis.map((resp) => (
                        <span
                          key={resp.rotulo}
                          className={`inline-flex max-w-full min-w-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold break-words ${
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

                  {/* Resumo Geral do Dia */}
                  <div
                    data-testid={`resumo-dia-${dia.dataIso}`}
                    className="min-w-0 max-w-full space-y-2"
                  >
                    <p className="break-words text-[11px] font-bold tracking-wide text-[#6E584C] uppercase">
                      Resumo Geral do Dia
                    </p>

                    <div className="flex min-w-0 max-w-full flex-wrap gap-2">
                      {dia.resumoProdutos.map((item) => {
                        const temVariacao =
                          item.variacaoDia !== null && item.variacaoDia !== 0;

                        return (
                          <span
                            key={item.produtoId}
                            data-testid={`chip-resumo-dia-${dia.dataIso}-${item.produtoId}`}
                            className={`inline-block max-w-full min-w-0 rounded-xl border px-3 py-1.5 text-xs leading-snug break-words ${
                              item.zerado
                                ? 'border-[#B53A22]/35 bg-[#FCE8E4] text-[#7F2312]'
                                : 'border-[#DFD2C2] bg-[#FBF6EF] text-[#3D281E]'
                            }`}
                          >
                            <span>{item.produtoNome}: </span>
                            <strong
                              className={`font-semibold tabular-nums ${
                                item.zerado
                                  ? 'text-[#7F2312]'
                                  : 'text-[#2C1E18]'
                              }`}
                            >
                              {item.saldoFinal} {item.unidade}
                            </strong>
                            {temVariacao && item.variacaoDia !== null && (
                              <span
                                className={`ml-1 text-[11px] font-semibold tabular-nums ${
                                  item.variacaoDia > 0
                                    ? 'text-[#3B6E47]'
                                    : 'text-[#9A2F1B]'
                                }`}
                              >
                                (
                                {item.variacaoDia > 0
                                  ? `+${item.variacaoDia}`
                                  : item.variacaoDia}
                                )
                              </span>
                            )}
                            {item.saidaObservada > 0 && (
                              <span
                                className={`tabular-nums ${
                                  item.zerado
                                    ? 'text-[#7F2312]/90'
                                    : 'text-[#6E584C]'
                                }`}
                              >
                                {' '}
                                · Saída: {item.saidaObservada} {item.unidade}
                              </span>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  {/* Acordeão: Ver por fluxo do turno */}
                  <div className="min-w-0 max-w-full border-t border-[#DFD2C2]/75 pt-3">
                    <button
                      type="button"
                      aria-expanded={fluxoAberto}
                      aria-controls={`fluxos-turno-${dia.dataIso}`}
                      data-testid={`toggle-fluxos-${dia.dataIso}`}
                      onClick={() => alternarFluxoDoDia(dia.dataIso)}
                      className="flex min-h-[44px] w-full max-w-full min-w-0 touch-manipulation items-center justify-between gap-2 rounded-xl border border-[#DFD2C2] bg-[#FBF6EF] px-3 py-2 text-left text-xs font-semibold text-[#4A3228] transition-colors hover:bg-[#EDE0D1] hover:text-[#2C1E18]"
                    >
                      <span className="min-w-0 flex-1 break-words">
                        Ver por fluxo do turno{' '}
                        <span className="font-normal tabular-nums text-[#6E584C]">
                          ({turnosComRegistro} de {dia.turnos.length}{' '}
                          {turnosComRegistro === 1
                            ? 'fluxo com contagem'
                            : 'fluxos com contagem'}
                          )
                        </span>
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
                        className="mt-2.5 min-w-0 max-w-full space-y-2"
                      >
                        {dia.turnos.map((resumoTurno) => {
                          const chaveTurno = `${dia.dataIso}:${resumoTurno.turno}`;
                          const turnoExpandido = Boolean(
                            turnosAbertos[chaveTurno]
                          );

                          if (!resumoTurno.possuiRegistros) {
                            return (
                              <div
                                key={resumoTurno.turno}
                                data-testid={`fluxo-turno-vazio-${dia.dataIso}-${resumoTurno.turno}`}
                                className="flex min-h-[44px] w-full max-w-full min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DFD2C2]/70 bg-[#F5ECE2]/65 px-3 py-2 text-xs text-[#6E584C]"
                              >
                                <span className="font-semibold text-[#4A3228]/80">
                                  {resumoTurno.rotuloTurno}
                                </span>
                                <span className="tabular-nums text-[11px]">
                                  0 itens conferidos · Sem registro
                                </span>
                              </div>
                            );
                          }

                          return (
                            <div
                              key={resumoTurno.turno}
                              data-testid={`fluxo-turno-${dia.dataIso}-${resumoTurno.turno}`}
                              className="w-full max-w-full min-w-0 overflow-hidden rounded-xl border border-[#DFD2C2] bg-[#FBF6EF]"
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
                                className="flex min-h-[44px] w-full max-w-full min-w-0 touch-manipulation items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-[#F5ECE2]"
                              >
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <span className="block break-words text-xs font-bold text-[#2C1E18]">
                                    {resumoTurno.rotuloTurno}
                                  </span>
                                  <span className="block break-words text-[11px] font-medium tabular-nums text-[#6E584C]">
                                    {resumoTurno.totalItensConferidos}{' '}
                                    {resumoTurno.totalItensConferidos === 1
                                      ? 'item conferido'
                                      : 'itens conferidos'}{' '}
                                    · Último às {resumoTurno.ultimoHorario}
                                    {resumoTurno.totalCheckpoints > 1
                                      ? ` · ${resumoTurno.totalCheckpoints} checkpoints`
                                      : ''}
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
                                  className="min-w-0 max-w-full space-y-2 border-t border-[#DFD2C2]/70 bg-[#F6EFE6]/60 p-3"
                                >
                                  {resumoTurno.responsaveis.length > 0 && (
                                    <p className="break-words text-[11px] font-medium text-[#6E584C]">
                                      Responsável:{' '}
                                      {resumoTurno.responsaveis
                                        .map((r) => r.rotulo)
                                        .join(', ')}
                                    </p>
                                  )}

                                  <div className="flex min-w-0 max-w-full flex-wrap gap-1.5">
                                    {resumoTurno.itens.map((item) => {
                                      const temDelta =
                                        item.variacao !== null &&
                                        item.variacao !== 0;

                                      return (
                                        <span
                                          key={item.produtoId}
                                          data-testid={`chip-turno-${dia.dataIso}-${resumoTurno.turno}-${item.produtoId}`}
                                          className={`inline-block max-w-full min-w-0 rounded-xl border px-2.5 py-1 text-xs leading-snug break-words ${
                                            item.zerado
                                              ? 'border-[#B53A22]/35 bg-[#FCE8E4] text-[#7F2312]'
                                              : 'border-[#DFD2C2] bg-[#FBF6EF] text-[#3D281E]'
                                          }`}
                                        >
                                          <span>{item.produtoNome}: </span>
                                          <strong
                                            className={`font-semibold tabular-nums ${
                                              item.zerado
                                                ? 'text-[#7F2312]'
                                                : 'text-[#2C1E18]'
                                            }`}
                                          >
                                            {item.quantidadeDigitada}{' '}
                                            {item.unidade}
                                          </strong>
                                          {temDelta && item.variacao !== null && (
                                            <span
                                              className={`ml-1 text-[11px] font-semibold tabular-nums ${
                                                item.variacao > 0
                                                  ? 'text-[#3B6E47]'
                                                  : 'text-[#9A2F1B]'
                                              }`}
                                            >
                                              (
                                              {item.variacao > 0
                                                ? `+${item.variacao}`
                                                : item.variacao}
                                              )
                                            </span>
                                          )}
                                        </span>
                                      );
                                    })}
                                  </div>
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
    </section>
  );
}
