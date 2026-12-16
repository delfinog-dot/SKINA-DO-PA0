import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  ExternalLink,
  Flame,
  Loader2,
  Package,
  ShoppingBag,
} from 'lucide-react';
import {
  MENSAGEM_SEM_CONEXAO,
  useBakery,
} from '../context/BakeryContext.tsx';
import { ProductIcon } from '../components/ui/ProductIcon.tsx';
import {
  CATALOGO_SETORES_VITRINE,
  LIMITE_MAXIMO_QUANTIDADE_VITRINE,
  MAX_DIGITOS_QUANTIDADE_VITRINE,
  ROTULO_CURTO_SETOR_VITRINE,
  ROTULO_ORIGEM_PRODUTO,
  calcularQuantidadeSugeridaReposicao,
  calcularResumoPicosFabricacao,
  descreverSugestaoAlertaReposicao,
  extrairQuantidadeReposicaoInput,
  formatarEquivalenciaBandejaPaes,
  obterEstadoBotaoSolicitarReposicao,
  obterIndicadorPicoFabricacaoProduto,
  obterIndicadorValidadeTempoProduto,
  obterOrigemPadraoPorSetor,
  validarQuantidadeReposicaoVitrine,
} from '../domain/vitraEngine.ts';
import type { ItemSugestaoReposicaoPosBalanco } from '../types/bakery.ts';
import {
  bloquearTeclasNaoInteiras,
  limitarTresDigitosInteiros,
} from '../utils/a11yHooks.ts';
import type {
  CategoriaProdutoVitrine,
  ItemVitrineView,
} from '../types/bakery.ts';

type FiltroCategoria = 'todas' | CategoriaProdutoVitrine;

const ROTULOS_FAIXA_SUGESTAO: Record<
  ItemSugestaoReposicaoPosBalanco['faixa'],
  string
> = {
  zerado: 'Zerado',
  critico: 'Crítico',
  atencao: 'Atenção',
};

interface LinhaAlertaFilaProps {
  item: ItemVitrineView;
  emOperacao: boolean;
  destaqueTempoReal: boolean;
  ehDestaqueDeepLink?: boolean;
  onRepor: (produtoId: string, quantidade: number) => Promise<void>;
}

function LinhaAlertaReposicao({
  item,
  emOperacao,
  destaqueTempoReal,
  ehDestaqueDeepLink = false,
  onRepor,
}: LinhaAlertaFilaProps) {
  const sugestao = descreverSugestaoAlertaReposicao(item);
  const [editandoQtd, setEditandoQtd] = useState<boolean>(false);
  const [qtdDigitada, setQtdDigitada] = useState<string>(() =>
    String(
      Math.min(
        LIMITE_MAXIMO_QUANTIDADE_VITRINE,
        sugestao.quantidadeParaConfirmar
      )
    )
  );
  const [repondoLocal, setRepondoLocal] = useState<boolean>(false);
  const repondoSyncRef = useRef<boolean>(false);

  const isZerado = item.quantidadeAtual === 0;
  const isCritico = item.quantidadeAtual <= item.estoqueMinimo;
  const equivalenciaBandeja = formatarEquivalenciaBandejaPaes(item);
  const origemEfetiva = item.origem ?? obterOrigemPadraoPorSetor(item.categoria);

  const validacaoQtd = validarQuantidadeReposicaoVitrine(qtdDigitada);
  const margemAteTeto = Math.max(
    0,
    LIMITE_MAXIMO_QUANTIDADE_VITRINE - item.quantidadeAtual
  );
  const qtdPadraoTeto = Math.min(
    margemAteTeto,
    sugestao.quantidadeParaConfirmar
  );
  const excedeTeto =
    validacaoQtd.valido &&
    validacaoQtd.quantidade !== null &&
    item.quantidadeAtual + validacaoQtd.quantidade >
      LIMITE_MAXIMO_QUANTIDADE_VITRINE;
  const qtdConfirmar = editandoQtd
    ? extrairQuantidadeReposicaoInput(qtdDigitada)
    : qtdPadraoTeto;

  const bloqueado = emOperacao || repondoLocal;

  const handleConfirmar = async () => {
    if (
      bloqueado ||
      repondoSyncRef.current ||
      qtdConfirmar === null ||
      qtdConfirmar < 1 ||
      excedeTeto
    ) {
      return;
    }
    repondoSyncRef.current = true;
    setRepondoLocal(true);
    try {
      await onRepor(item.id, qtdConfirmar);
      setEditandoQtd(false);
    } finally {
      repondoSyncRef.current = false;
      setRepondoLocal(false);
    }
  };

  return (
    <li
      data-testid={`alert-item-${item.id}`}
      data-produto-id={item.id}
      className={`flex min-w-0 flex-col gap-2.5 overflow-hidden px-3 py-3 transition-colors sm:flex-row sm:items-center sm:justify-between sm:px-4 ${
        ehDestaqueDeepLink
          ? 'bg-[#FFF3C4] ring-4 ring-inset ring-[#DFAF3F]'
          : destaqueTempoReal
          ? 'bg-[#FCE8E4]/90'
          : isZerado || isCritico
          ? 'bg-[#FCE8E4]/40'
          : 'bg-[#FBF0D9]/35'
      }`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <div
          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
            isZerado || isCritico
              ? 'bg-[#B53A22]/15 text-[#9A2F1B]'
              : 'bg-[#B45309]/15 text-[#8A3E07]'
          }`}
        >
          <ProductIcon icone={item.icone} className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span className="min-w-0 break-words whitespace-normal text-sm font-bold leading-snug text-[#2C1E18]">
              {item.nome}
            </span>
            <span
              className={`inline-flex max-w-full min-w-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                isZerado
                  ? 'bg-[#9A2F1B] text-white'
                  : isCritico
                  ? 'border border-[#B53A22]/35 bg-[#FCE8E4] text-[#9A2F1B]'
                  : 'border border-[#B45309]/35 bg-[#FBF0D9] text-[#8A3E07]'
              }`}
            >
              <AlertTriangle className="h-3 w-3 shrink-0" />
              <span className="break-words whitespace-normal">
                {isZerado ? 'Zerado' : isCritico ? 'Crítico' : 'Atenção'}
              </span>
            </span>
            <span className="max-w-full break-words whitespace-normal rounded-md bg-[#EDE0D1] px-1.5 py-0.5 text-[11px] font-medium text-[#4A3228]">
              {ROTULO_CURTO_SETOR_VITRINE[item.categoria]}
            </span>
            <span className="max-w-full break-words whitespace-normal rounded-md border border-[#DFD2C2] bg-[#FBF6EF] px-1.5 py-0.5 text-[10px] font-semibold text-[#6E584C]">
              {ROTULO_ORIGEM_PRODUTO[origemEfetiva]}
            </span>
          </div>

          <p className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 break-words whitespace-normal text-xs tabular-nums text-[#6E584C]">
            <span className="min-w-0 break-words">
              Saldo:{' '}
              <strong className="font-bold text-[#2C1E18]">
                {item.quantidadeAtual} {item.unidade}
              </strong>
              {equivalenciaBandeja ? ` (${equivalenciaBandeja})` : ''}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Mín: {item.estoqueMinimo} {item.unidade}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Meta: {item.estoqueIdeal} {item.unidade}
            </span>
            <span aria-hidden="true">·</span>
            <span className="min-w-0 break-words font-bold text-[#9A2F1B]">
              {sugestao.rotuloAcao}
            </span>
          </p>
        </div>
      </div>

      <div className="flex min-w-0 flex-col items-stretch gap-1.5 sm:shrink-0 sm:items-end">
        <div className="flex min-w-0 flex-wrap items-center gap-2 sm:justify-end">
          {editandoQtd ? (
            <div className="flex items-center gap-1.5">
              <label htmlFor={`repor-rapido-${item.id}`} className="sr-only">
                Quantidade a repor ({item.unidade})
              </label>
              <input
                id={`repor-rapido-${item.id}`}
                data-testid={`vitrine-repor-input-${item.id}`}
                type="number"
                onKeyDown={(e) => {
                  bloquearTeclasNaoInteiras(e);
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    setEditandoQtd(false);
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleConfirmar();
                  }
                }}
                inputMode="numeric"
                pattern="[0-9]*"
                min={1}
                max={Math.max(1, margemAteTeto)}
                maxLength={MAX_DIGITOS_QUANTIDADE_VITRINE}
                step={1}
                aria-invalid={!validacaoQtd.valido || excedeTeto}
                disabled={bloqueado}
                value={qtdDigitada}
                onChange={(e) =>
                  setQtdDigitada(limitarTresDigitosInteiros(e.target.value))
                }
                className={`h-11 w-20 rounded-xl border bg-[#FBF6EF] px-2 text-center text-sm font-bold tabular-nums text-[#2C1E18] focus:outline-none ${
                  !validacaoQtd.valido || excedeTeto
                    ? 'border-[#B53A22] bg-[#FCE8E4] text-[#7F2312]'
                    : 'border-[#4A3228]'
                }`}
              />
            </div>
          ) : (
            <button
              type="button"
              disabled={bloqueado || margemAteTeto < 1}
              onClick={() => {
                const sugerida = Math.min(
                  Math.max(1, margemAteTeto),
                  calcularQuantidadeSugeridaReposicao(item)
                );
                setQtdDigitada(String(sugerida));
                setEditandoQtd(true);
              }}
              className="min-h-[44px] rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-2.5 py-2 text-xs font-semibold tabular-nums text-[#4A3228] transition-colors hover:bg-[#EDE0D1] disabled:opacity-50"
            >
              {margemAteTeto < 1
                ? `Teto ${LIMITE_MAXIMO_QUANTIDADE_VITRINE}`
                : `+${Math.max(1, qtdPadraoTeto)} ${item.unidade}`}
            </button>
          )}

          <button
            type="button"
            disabled={
              bloqueado ||
              qtdConfirmar === null ||
              qtdConfirmar < 1 ||
              excedeTeto
            }
            onClick={() => void handleConfirmar()}
            data-testid={`alert-repor-btn-${item.id}`}
            className="inline-flex min-h-[44px] max-w-full min-w-0 flex-1 touch-manipulation items-center justify-center gap-1.5 rounded-xl bg-[#4A3228] px-3 py-2 text-center text-xs font-semibold text-[#FAF4EC] transition-colors hover:bg-[#3D281E] disabled:cursor-not-allowed disabled:opacity-50 sm:flex-initial sm:px-3.5"
          >
            {bloqueado ? (
              <>
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                <span className="min-w-0 break-words whitespace-normal leading-tight">
                  Repondo...
                </span>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0 break-words whitespace-normal leading-tight">
                  Confirmar reposição
                </span>
              </>
            )}
          </button>
        </div>

        {editandoQtd && (excedeTeto || !validacaoQtd.valido) && (
          <p
            role="alert"
            data-testid={`vitrine-repor-erro-${item.id}`}
            className="min-w-0 break-words text-right text-[11px] font-semibold tabular-nums text-[#9A2F1B]"
          >
            {excedeTeto
              ? `Máximo para repor agora: +${margemAteTeto} ${item.unidade} (teto ${LIMITE_MAXIMO_QUANTIDADE_VITRINE}).`
              : validacaoQtd.erro ??
                `Informe de 1 a ${Math.max(1, margemAteTeto)} ${item.unidade}.`}
          </p>
        )}
      </div>
    </li>
  );
}

interface LinhaItemVitrineProps {
  item: ItemVitrineView;
  emOperacao: boolean;
  sugestaoPosBalanco?: ItemSugestaoReposicaoPosBalanco;
  onSolicitar: (
    produtoId: string,
    nivel?: 'atencao' | 'critico'
  ) => Promise<{ ok: boolean; erro?: string }>;
}

function LinhaItemVitrine({
  item,
  emOperacao,
  sugestaoPosBalanco,
  onSolicitar,
}: LinhaItemVitrineProps) {
  const [solicitandoLocal, setSolicitandoLocal] = useState<boolean>(false);
  const solicitandoSyncRef = useRef<boolean>(false);
  const [confirmadoRecente, setConfirmadoRecente] = useState<boolean>(false);
  const timerConfirmadoRef = useRef<number | null>(null);
  const [erroLocal, setErroLocal] = useState<string | null>(null);
  const botaoSolicitar = obterEstadoBotaoSolicitarReposicao(item);
  const ehSetorPaes = item.categoria === 'forno';
  const indicadorTempo = ehSetorPaes
    ? null
    : obterIndicadorValidadeTempoProduto(item);
  const indicadorPico = ehSetorPaes
    ? null
    : obterIndicadorPicoFabricacaoProduto(item);
  const equivalenciaBandeja = formatarEquivalenciaBandejaPaes(item);
  const bloqueado = emOperacao || solicitandoLocal;

  useEffect(() => {
    return () => {
      if (timerConfirmadoRef.current !== null) {
        window.clearTimeout(timerConfirmadoRef.current);
      }
    };
  }, []);

  const handleSolicitar = async () => {
    if (bloqueado || solicitandoSyncRef.current) return;
    solicitandoSyncRef.current = true;
    setErroLocal(null);
    setSolicitandoLocal(true);
    try {
      const resultado = await onSolicitar(
        item.id,
        botaoSolicitar.nivelSolicitacao
      );
      if (resultado.ok) {
        setConfirmadoRecente(true);
        if (timerConfirmadoRef.current !== null) {
          window.clearTimeout(timerConfirmadoRef.current);
        }
        timerConfirmadoRef.current = window.setTimeout(() => {
          timerConfirmadoRef.current = null;
          setConfirmadoRecente(false);
        }, 4000);
      } else if (resultado.erro !== MENSAGEM_SEM_CONEXAO) {
        setErroLocal(
          resultado.erro ??
            'Não foi possível solicitar a reposição. Tente novamente.'
        );
      }
    } catch (err) {
      setErroLocal(
        err instanceof Error
          ? err.message
          : 'Falha ao enviar solicitação de reposição.'
      );
    } finally {
      solicitandoSyncRef.current = false;
      setSolicitandoLocal(false);
    }
  };

  const isCriticoOuZerado = botaoSolicitar.faixaEstoque === 'critico';
  const isAtencao = botaoSolicitar.faixaEstoque === 'atencao';

  return (
    <li
      data-testid={`vitrine-row-${item.id}`}
      data-status={item.status}
      data-faixa-estoque={botaoSolicitar.faixaEstoque}
      data-sugestao-balanco={sugestaoPosBalanco ? 'sim' : undefined}
      className={`flex min-w-0 flex-col gap-2.5 overflow-hidden px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4 ${
        isCriticoOuZerado
          ? 'bg-[#FCE8E4]/35'
          : isAtencao || botaoSolicitar.alertaAtivo
          ? 'bg-[#FBF0D9]/30'
          : ''
      } ${sugestaoPosBalanco ? 'ring-2 ring-inset ring-[#C86D51]/65' : ''}`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <div
          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
            isCriticoOuZerado
              ? 'bg-[#B53A22]/15 text-[#9A2F1B]'
              : isAtencao || botaoSolicitar.alertaAtivo
              ? 'bg-[#B45309]/15 text-[#8A3E07]'
              : 'bg-[#E7F2EA] text-[#3B6244]'
          }`}
        >
          <ProductIcon icone={item.icone} className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span className="min-w-0 break-words whitespace-normal text-sm font-bold text-[#2C1E18]">
              {item.nome}
            </span>
            <span className="max-w-full break-words whitespace-normal rounded-md bg-[#EDE0D1] px-1.5 py-0.5 text-[11px] font-medium text-[#4A3228]">
              {ROTULO_CURTO_SETOR_VITRINE[item.categoria]}
            </span>
            {isCriticoOuZerado ? (
              <span className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-full bg-[#FCE8E4] px-2 py-0.5 text-[11px] font-bold text-[#9A2F1B]">
                <AlertTriangle className="h-3 w-3 shrink-0" />
                <span className="break-words whitespace-normal">
                  {botaoSolicitar.zerado ? 'Zerado' : 'Crítico'}
                </span>
              </span>
            ) : isAtencao || botaoSolicitar.alertaAtivo ? (
              <span className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-full bg-[#FBF0D9] px-2 py-0.5 text-[11px] font-semibold text-[#8A3E07]">
                <AlertTriangle className="h-3 w-3 shrink-0" />
                <span className="break-words whitespace-normal">
                  {botaoSolicitar.alertaAtivo && !isAtencao
                    ? 'Alerta pendente'
                    : 'Atenção'}
                </span>
              </span>
            ) : (
              <span className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-full bg-[#E7F2EA] px-2 py-0.5 text-[11px] font-semibold text-[#2A4C32]">
                <CheckCircle2 className="h-3 w-3 shrink-0" />
                <span>OK</span>
              </span>
            )}
            {sugestaoPosBalanco && (
              <span className="inline-flex max-w-full min-w-0 items-center break-words rounded-full border border-[#C86D51]/45 bg-[#FBF0D9] px-2 py-0.5 text-[10px] font-bold text-[#78350F]">
                {sugestaoPosBalanco.novaUrgencia ? 'Novo no balanço' : 'Balanço'}
              </span>
            )}
            {botaoSolicitar.alertaAtivo && (
              <span
                data-testid={`vitrine-fila-ativa-${item.id}`}
                className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-full border border-[#4E7A58]/35 bg-[#E7F2EA] px-2 py-0.5 text-[10px] font-bold text-[#2A4C32]"
              >
                <CheckCircle2 className="h-3 w-3 shrink-0" />
                <span className="break-words whitespace-normal">
                  Em Pedir p/ Repor
                </span>
              </span>
            )}
          </div>

          <p className="mt-0.5 min-w-0 break-words whitespace-normal text-xs tabular-nums text-[#4A3228]">
            Atual:{' '}
            <strong
              data-testid={`saldo-vitrine-${item.id}`}
              className="font-bold text-[#2C1E18]"
            >
              {item.quantidadeAtual} {item.unidade}
            </strong>
            {equivalenciaBandeja ? (
              <span className="font-semibold text-[#2C1E18]">
                {` (${equivalenciaBandeja})`}
              </span>
            ) : (
              ''
            )}{' '}
            · Mín: {item.estoqueMinimo} {item.unidade} · Meta:{' '}
            {item.estoqueIdeal} {item.unidade}
          </p>

          {!ehSetorPaes && indicadorTempo && (
            <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5 text-[11px]">
              <span
                className={`inline-flex max-w-full min-w-0 items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold ${
                  indicadorTempo.exigeConferenciaFrescor
                    ? 'border border-[#B45309]/45 bg-[#F7E2B8] text-[#6E3005]'
                    : 'border border-[#C9B59F] bg-[#EFE4D6] text-[#3D281E]'
                }`}
              >
                <Clock className="h-3 w-3 shrink-0" />
                <span className="min-w-0 break-words whitespace-normal">
                  {indicadorTempo.rotuloValidade}
                  {indicadorTempo.rotuloTempoDesdeAtualizacao
                    ? ` · ${indicadorTempo.rotuloTempoDesdeAtualizacao}`
                    : ''}
                </span>
              </span>

              {indicadorPico && (
                <span
                  className={`inline-flex max-w-full min-w-0 items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold ${
                    indicadorPico.emHorarioDePico
                      ? 'border border-[#C86D51]/50 bg-[#FADAD3] text-[#7F2312]'
                      : 'border border-[#C9B59F] bg-[#EFE4D6] text-[#3D281E]'
                  }`}
                >
                  <Flame className="h-3 w-3 shrink-0 text-[#C86D51]" />
                  <span className="min-w-0 break-words whitespace-normal">
                    {indicadorPico.rotuloCurto}
                  </span>
                </span>
              )}
            </div>
          )}
          {erroLocal && (
            <p
              role="alert"
              data-testid={`vitrine-solicitar-erro-${item.id}`}
              className="mt-1.5 min-w-0 break-words rounded-lg border border-[#B53A22]/40 bg-[#FCE8E4] px-2.5 py-1.5 text-[11px] font-semibold text-[#9A2F1B]"
            >
              {erroLocal}
            </p>
          )}
        </div>
      </div>

      {botaoSolicitar.visivel && (
        <div className="flex min-w-0 flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">
          <button
            type="button"
            disabled={bloqueado}
            onClick={() => void handleSolicitar()}
            data-testid={`vitrine-solicitar-btn-${item.id}`}
            data-faixa-estoque={botaoSolicitar.faixaEstoque}
            data-prioridade={botaoSolicitar.variante}
            className={`flex min-h-[44px] max-w-full min-w-0 flex-1 touch-manipulation items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-center text-xs leading-tight transition-colors disabled:cursor-not-allowed disabled:opacity-50 sm:flex-initial ${
              confirmadoRecente
                ? 'border border-[#23422A] bg-[#2A4C32] font-bold text-white shadow-sm'
                : botaoSolicitar.variante === 'alta_prioridade'
                ? 'animate-solicitar-critico-pulse motion-reduce:animate-none border border-[#7F2312] bg-[#9A2F1B] font-bold text-white shadow-md ring-2 ring-[#B53A22]/30 hover:bg-[#7F2312] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7F2312] focus-visible:ring-offset-2'
                : botaoSolicitar.alertaAtivo
                ? 'border border-[#3D281E] bg-[#4A3228] font-bold text-[#FAF4EC] shadow-sm hover:bg-[#3D281E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4A3228] focus-visible:ring-offset-2'
                : 'border border-[#6E3005] bg-[#8A3E07] font-bold text-white shadow-sm hover:bg-[#713105] active:bg-[#5C2704] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A3E07] focus-visible:ring-offset-2'
            }`}
          >
            {solicitandoLocal ? (
              <>
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                <span className="min-w-0 break-words whitespace-normal">
                  Solicitando...
                </span>
              </>
            ) : confirmadoRecente ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0 break-words whitespace-normal">
                  Solicitação enviada!
                </span>
              </>
            ) : (
              <>
                <BellRing className="h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0 break-words whitespace-normal">
                  {botaoSolicitar.rotulo}
                </span>
              </>
            )}
          </button>
        </div>
      )}
    </li>
  );
}

export function VitrineDashboardView() {
  const {
    perfilAtivo,
    carregandoVitrine,
    produtosEmOperacao,
    itensVitrine,
    resumoVitrine,
    alertasReposicao,
    ultimasConferencias,
    alertaTempoRealDestaqueId,
    sugestaoReposicaoPosBalanco,
    reporProduto,
    solicitarReposicao,
    copiarListaReposicaoWhatsApp,
    enviarListaReposicaoWhatsApp,
    limparSugestaoReposicaoPosBalanco,
    selecionarAba,
    focoDeepLinkItemAlerta,
    consumirFocoDeepLinkItemAlerta,
  } = useBakery();

  const [filtroSetor, setFiltroSetor] = useState<FiltroCategoria>('todas');
  const [focarItensBalanco, setFocarItensBalanco] = useState<boolean>(false);
  const listaItensVitrineRef = useRef<HTMLDivElement | null>(null);
  const [produtoDeepLinkDestaqueId, setProdutoDeepLinkDestaqueId] =
    useState<string | null>(null);
  const [avisoFiltroDeepLink, setAvisoFiltroDeepLink] = useState(false);

  useEffect(() => {
    if (!focoDeepLinkItemAlerta) return;
    const produtoAlvo =
      alertasReposicao.find(
        (item) => item.id === focoDeepLinkItemAlerta.produtoId
      ) ??
      itensVitrine.find(
        (item) => item.id === focoDeepLinkItemAlerta.produtoId
      );
    if (
      filtroSetor !== 'todas' &&
      (!produtoAlvo || produtoAlvo.categoria !== filtroSetor)
    ) {
      setFiltroSetor('todas');
      setAvisoFiltroDeepLink(true);
    }
    setFocarItensBalanco(false);
  }, [alertasReposicao, filtroSetor, focoDeepLinkItemAlerta, itensVitrine]);

  useEffect(() => {
    if (!focoDeepLinkItemAlerta) return;
    const timerId = window.setTimeout(
      () => consumirFocoDeepLinkItemAlerta(),
      15000
    );
    return () => window.clearTimeout(timerId);
  }, [consumirFocoDeepLinkItemAlerta, focoDeepLinkItemAlerta]);

  useEffect(() => {
    if (!produtoDeepLinkDestaqueId) return;
    const timerId = window.setTimeout(
      () => setProdutoDeepLinkDestaqueId(null),
      6000
    );
    return () => window.clearTimeout(timerId);
  }, [produtoDeepLinkDestaqueId]);

  useEffect(() => {
    if (!avisoFiltroDeepLink) return;
    const timerId = window.setTimeout(
      () => setAvisoFiltroDeepLink(false),
      5000
    );
    return () => window.clearTimeout(timerId);
  }, [avisoFiltroDeepLink]);

  const sugestoesPorProduto = useMemo(
    () =>
      new Map(
        (sugestaoReposicaoPosBalanco?.itens ?? []).map((item) => [
          item.produtoId,
          item,
        ])
      ),
    [sugestaoReposicaoPosBalanco]
  );

  const alertasFiltrados = useMemo(() => {
    if (filtroSetor === 'todas') return alertasReposicao;
    return alertasReposicao.filter((i) => i.categoria === filtroSetor);
  }, [alertasReposicao, filtroSetor]);

  useEffect(() => {
    if (!focoDeepLinkItemAlerta) return;
    const card = Array.from(
      document.querySelectorAll<HTMLElement>('[data-produto-id]')
    ).find(
      (elemento) =>
        elemento.dataset.produtoId === focoDeepLinkItemAlerta.produtoId
    );
    if (!card) return;
    setProdutoDeepLinkDestaqueId(focoDeepLinkItemAlerta.produtoId);
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    consumirFocoDeepLinkItemAlerta();
  }, [
    alertasFiltrados,
    consumirFocoDeepLinkItemAlerta,
    focoDeepLinkItemAlerta,
  ]);

  const itensVitrineFiltrados = useMemo(() => {
    return itensVitrine.filter((item) => {
      if (filtroSetor !== 'todas' && item.categoria !== filtroSetor) {
        return false;
      }
      if (focarItensBalanco && !sugestoesPorProduto.has(item.id)) {
        return false;
      }
      return true;
    });
  }, [itensVitrine, filtroSetor, focarItensBalanco, sugestoesPorProduto]);

  const resumoPicos = useMemo(
    () =>
      calcularResumoPicosFabricacao({
        produtos: itensVitrineFiltrados,
        conferencias: ultimasConferencias,
      }),
    [itensVitrineFiltrados, ultimasConferencias]
  );

  const handleReporFila = async (produtoId: string, quantidade: number) => {
    await reporProduto(produtoId, quantidade, 'alerta');
  };

  const handleFocarItensBalanco = () => {
    setFiltroSetor('todas');
    setFocarItensBalanco(true);
    window.requestAnimationFrame(() => {
      listaItensVitrineRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
  };

  const handleLimparDestaqueBalanco = () => {
    setFocarItensBalanco(false);
    limparSugestaoReposicaoPosBalanco();
  };

  return (
    <section
      aria-labelledby="vitrine-heading"
      data-testid="vitrine-dashboard-view"
      className="w-full max-w-full min-w-0 space-y-3.5 overflow-x-hidden sm:space-y-4"
    >
      {sugestaoReposicaoPosBalanco && (
        <aside
          role="status"
          aria-live="polite"
          data-testid="sugestao-reposicao-pos-balanco"
          className="min-w-0 overflow-hidden rounded-2xl border-2 border-[#B53A22]/45 bg-[#FCE8E4] p-3 shadow-vitra sm:p-4"
        >
          <div className="flex min-w-0 flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <div className="min-w-0 flex-1">
              <p className="break-words text-sm font-bold text-[#7F2312]">
                Reposição urgente sugerida pelo balanço
              </p>
              <p className="mt-0.5 min-w-0 break-words text-xs text-[#7F2312]">
                Turno da{' '}
                {sugestaoReposicaoPosBalanco.turno === 'manha'
                  ? 'Manhã'
                  : 'Tarde'}{' '}
                · {sugestaoReposicaoPosBalanco.horarioConclusao} ·{' '}
                {sugestaoReposicaoPosBalanco.itens.length}{' '}
                {sugestaoReposicaoPosBalanco.itens.length === 1
                  ? 'item precisa'
                  : 'itens precisam'}{' '}
                de reposição
              </p>
              <ul className="mt-2 flex min-w-0 flex-wrap gap-1.5">
                {sugestaoReposicaoPosBalanco.itens.slice(0, 5).map((item) => (
                  <li
                    key={item.produtoId}
                    className="inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-lg border border-[#B53A22]/25 bg-[#FFF8F6] px-2 py-1 text-[11px] font-semibold text-[#6D2518]"
                  >
                    <span className="min-w-0 break-words">{item.produtoNome}</span>
                    <span className="shrink-0 rounded-full bg-[#FCE8E4] px-1.5 py-0.5 text-[10px] font-bold">
                      {ROTULOS_FAIXA_SUGESTAO[item.faixa]}
                    </span>
                    {item.novaUrgencia && (
                      <span className="shrink-0 rounded-full bg-[#9A2F1B] px-1.5 py-0.5 text-[10px] font-bold text-white">
                        Novo
                      </span>
                    )}
                  </li>
                ))}
                {sugestaoReposicaoPosBalanco.itens.length > 5 && (
                  <li className="inline-flex max-w-full min-w-0 items-center break-words rounded-lg bg-[#FFF8F6] px-2 py-1 text-[11px] font-semibold text-[#6D2518]">
                    +{sugestaoReposicaoPosBalanco.itens.length - 5} itens
                  </li>
                )}
              </ul>
            </div>
            <div className="flex w-full min-w-0 flex-wrap gap-2 md:w-auto md:shrink-0">
              <button
                type="button"
                onClick={handleFocarItensBalanco}
                data-testid="focar-itens-sugeridos-balanco-btn"
                className="inline-flex min-h-[44px] min-w-0 flex-1 touch-manipulation items-center justify-center rounded-xl bg-[#9A2F1B] px-3 py-2 text-center text-xs font-bold text-white hover:bg-[#7F2312] md:flex-none"
              >
                Focar itens
              </button>
              <button
                type="button"
                onClick={handleLimparDestaqueBalanco}
                data-testid="limpar-sugestao-balanco-btn"
                className="inline-flex min-h-[44px] min-w-0 flex-1 touch-manipulation items-center justify-center rounded-xl border border-[#B53A22]/35 bg-[#FFF8F6] px-3 py-2 text-center text-xs font-semibold text-[#7F2312] hover:bg-white md:flex-none"
              >
                Limpar destaque
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Cabeçalho enxuto para celular */}
      <div className="flex w-full max-w-full min-w-0 flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="w-full min-w-0 md:flex-1">
          <h1
            id="vitrine-heading"
            className="max-w-full break-words text-lg font-bold tracking-tight text-[#2C1E18] sm:text-xl"
          >
            Vitrine & Painel de Reposição
          </h1>
          <p className="max-w-full break-words text-xs text-[#6E584C]">
            Níveis da vitrine em tempo real e lista unificada para WhatsApp
          </p>
        </div>

        <div className="flex w-full min-w-0 flex-wrap gap-2 md:w-auto md:items-center md:justify-end">
          <button
            type="button"
            onClick={() => selecionarAba('estoque')}
            className="inline-flex min-h-[44px] min-w-0 max-w-full flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#DFD2C2] bg-[#FBF6EF] px-3 py-2 text-xs font-semibold text-[#4A3228] transition-colors hover:bg-[#EDE0D1] md:flex-none"
          >
            <Package className="h-3.5 w-3.5 shrink-0 text-[#C86D51]" />
            <span className="min-w-0 break-words whitespace-normal">Ver Estoque</span>
          </button>
          <button
            type="button"
            onClick={() => selecionarAba('contagem')}
            className="inline-flex min-h-[44px] min-w-0 max-w-full flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#4A3228] px-3 py-2 text-xs font-semibold text-[#FAF4EC] transition-colors hover:bg-[#3D281E] md:flex-none"
          >
            <ClipboardCheck className="h-3.5 w-3.5 shrink-0 text-[#E39A81]" />
            <span className="min-w-0 break-words whitespace-normal">Balanço</span>
          </button>
        </div>
      </div>

      {/* Resumo compacto em 3 indicadores (responsivo de 360px a desktop sem truncar rótulos) */}
      <div
        data-testid="vitrine-summary-cards"
        className="grid w-full min-w-0 grid-cols-3 gap-2"
      >
        <div className="min-w-0 overflow-hidden rounded-2xl border border-[#B53A22]/25 bg-[#FCE8E4] px-2 py-2.5 shadow-vitra sm:px-3">
          <p className="break-words whitespace-normal text-[11px] font-semibold leading-tight text-[#9A2F1B]">
            Crítico
          </p>
          <p
            data-testid="summary-criticos-count"
            className="mt-0.5 text-xl font-bold leading-tight tabular-nums text-[#7F2312] sm:text-2xl"
          >
            {resumoVitrine.criticos}
          </p>
        </div>

        <div className="min-w-0 overflow-hidden rounded-2xl border border-[#B45309]/25 bg-[#FBF0D9] px-2 py-2.5 shadow-vitra sm:px-3">
          <p className="break-words whitespace-normal text-[11px] font-semibold leading-tight text-[#92400E]">
            Atenção
          </p>
          <p
            data-testid="summary-atencao-count"
            className="mt-0.5 text-xl font-bold leading-tight tabular-nums text-[#8A3E07] sm:text-2xl"
          >
            {resumoVitrine.atencao}
          </p>
        </div>

        <div className="min-w-0 overflow-hidden rounded-2xl border border-[#4E7A58]/25 bg-[#E7F2EA] px-2 py-2.5 shadow-vitra sm:px-3">
          <p className="break-words whitespace-normal text-[11px] font-semibold leading-tight text-[#3B6244]">
            Abastecidos
          </p>
          <p
            data-testid="summary-abastecidos-count"
            className="mt-0.5 text-xl font-bold leading-tight tabular-nums text-[#2A4C32] sm:text-2xl"
          >
            {resumoVitrine.abastecidos}
          </p>
        </div>
      </div>

      {/* Filtro rápido por Setor (scroll horizontal ergonômico no celular) */}
      <div
        role="group"
        aria-label="Filtrar vitrine por setor"
        data-testid="vitrine-filtros-setor"
        className="flex w-full max-w-full gap-1.5 overflow-x-auto rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] p-2 shadow-vitra"
      >
        {(
          [
            { id: 'todas' as const, label: 'Todos os setores' },
            ...CATALOGO_SETORES_VITRINE.map((s) => ({
              id: s.id,
              label: s.rotuloCurto,
            })),
          ]
        ).map((setor) => {
          const ativo = filtroSetor === setor.id;
          return (
            <button
              key={setor.id}
              type="button"
              aria-pressed={ativo}
              data-testid={`filtro-setor-${setor.id}`}
              onClick={() => {
                setFiltroSetor(setor.id);
                setFocarItensBalanco(false);
              }}
              className={`min-h-[40px] shrink-0 touch-manipulation whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                ativo
                  ? 'bg-[#C86D51] text-[#FAF4EC]'
                  : 'bg-[#F5ECE2] text-[#4A3228] hover:bg-[#EDE0D1]'
              }`}
            >
              {setor.label}
            </button>
          );
        })}
      </div>

      {/* Indicador compacto de Picos de Fabricação (quando aplicável aos produtos visíveis) */}
      {resumoPicos.aplicavel && (
        <div
          data-testid="picos-fabricacao-card"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#C86D51]/30 bg-[#FBF6EF] px-3.5 py-2.5 text-xs shadow-vitra sm:px-4"
        >
          <div className="flex min-w-0 items-center gap-2">
            <Flame className="h-4 w-4 shrink-0 text-[#C86D51]" />
            <span className="font-bold text-[#2C1E18]">
              {resumoPicos.rotuloJanelaAtual}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 tabular-nums text-[#6E584C]">
            {resumoPicos.rotuloTurnoMaiorGiro && (
              <span className="rounded-lg bg-[#F5ECE2] px-2 py-0.5 font-semibold text-[#4A3228]">
                Maior giro: {resumoPicos.rotuloTurnoMaiorGiro}
              </span>
            )}
            {resumoPicos.bandejasPaesSugeridas > 0 && (
              <span className="rounded-lg bg-[#FBF0D9] px-2 py-0.5 font-semibold text-[#8A3E07]">
                Fornada sugerida: ~
                {String(resumoPicos.bandejasPaesSugeridas).replace('.', ',')}{' '}
                bdj
              </span>
            )}
          </div>
        </div>
      )}

      {carregandoVitrine && itensVitrine.length === 0 ? (
        <div
          role="status"
          aria-live="polite"
          data-testid="vitrine-loading-state"
          className="flex min-h-[160px] flex-col items-center justify-center gap-3 rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] p-6 text-center shadow-vitra"
        >
          <Loader2 className="h-6 w-6 animate-spin text-[#C86D51]" />
          <p className="text-sm font-medium text-[#6E584C]">
            Sincronizando vitrine e alertas...
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {/* Painel de Reposição unificado em "Pedir para Repor" */}
          <div
            data-testid="painel-pedir-para-repor"
            className="overflow-hidden rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] shadow-vitra"
          >
            {avisoFiltroDeepLink && (
              <p
                role="status"
                aria-live="polite"
                className="border-b border-[#DFAF3F]/60 bg-[#FFF3C4] px-4 py-2 text-xs font-medium text-[#4A3228]"
              >
                Filtro de setor ajustado para exibir o item da notificação.
              </p>
            )}
            <div className="flex flex-col gap-2.5 border-b border-[#E6DACB] bg-[#F6EFE6] px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
              <div className="flex min-w-0 items-center gap-2">
                <ShoppingBag className="h-4 w-4 shrink-0 text-[#9A3F24]" />
                <h2
                  data-testid="pedir-para-repor-count"
                  className="text-xs font-bold uppercase tracking-wide tabular-nums text-[#2C1E18] sm:text-sm"
                >
                  Pedir para Repor ({alertasFiltrados.length})
                </h2>
              </div>

              {(perfilAtivo?.papel === 'gestao' ||
                alertasReposicao.length > 0) && (
                <div className="grid w-full min-w-0 grid-cols-1 gap-2 min-[420px]:flex min-[420px]:w-auto min-[420px]:flex-wrap min-[420px]:items-center">
                  <button
                    type="button"
                    onClick={() => void copiarListaReposicaoWhatsApp()}
                    data-testid="copy-whatsapp-list-btn"
                    className="inline-flex min-h-[44px] max-w-full min-w-0 touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-[#C86D51]/45 bg-[#FBF6EF] px-3.5 py-2 text-center text-xs font-bold text-[#9A3F24] transition-colors hover:bg-[#F5ECE2]"
                  >
                    <Copy className="h-3.5 w-3.5 shrink-0" />
                    <span className="min-w-0 break-words whitespace-normal leading-tight">
                      Copiar p/ WhatsApp
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void enviarListaReposicaoWhatsApp()}
                    data-testid="send-whatsapp-list-btn"
                    className="inline-flex min-h-[44px] max-w-full min-w-0 touch-manipulation items-center justify-center gap-1.5 rounded-xl bg-[#C86D51] px-3.5 py-2 text-center text-xs font-bold text-[#FAF4EC] transition-colors hover:bg-[#B35A3E]"
                  >
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    <span className="min-w-0 break-words whitespace-normal leading-tight">
                      Enviar WhatsApp
                    </span>
                  </button>
                </div>
              )}
            </div>

            {alertasFiltrados.length === 0 ? (
              <p className="px-4 py-4 text-center text-xs text-[#6E584C]">
                Nenhum item pendente em Pedir para repor neste filtro.
              </p>
            ) : (
              <ul className="divide-y divide-[#E6DACB]">
                {alertasFiltrados.map((item) => (
                  <LinhaAlertaReposicao
                    key={item.id}
                    item={item}
                    emOperacao={Boolean(produtosEmOperacao[item.id])}
                    destaqueTempoReal={alertaTempoRealDestaqueId === item.id}
                    ehDestaqueDeepLink={produtoDeepLinkDestaqueId === item.id}
                    onRepor={handleReporFila}
                  />
                ))}
              </ul>
            )}
          </div>

          {/* Espelho da Vitrine por nível de estoque (botão oculto em OK sem alerta, discreto em Atenção, chamativo em Crítico/Zerado) */}
          <div
            data-testid="vitrine-espelho-list"
            ref={listaItensVitrineRef}
            className="overflow-hidden rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] shadow-vitra"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6DACB] bg-[#F6EFE6] px-3.5 py-2.5 sm:px-4">
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4 shrink-0 text-[#4A3228]" />
                <h2 className="min-w-0 break-words text-xs font-bold uppercase tracking-wide tabular-nums text-[#2C1E18] sm:text-sm">
                  {focarItensBalanco
                    ? 'Itens sugeridos no Balanço'
                    : 'Itens na Vitrine'}{' '}
                  ({itensVitrineFiltrados.length})
                </h2>
              </div>
              <span className="text-[11px] font-medium text-[#6E584C]">
                Solicite reposição conforme o nível do saldo
              </span>
            </div>

            {itensVitrineFiltrados.length === 0 ? (
              <p className="px-4 py-5 text-center text-xs text-[#6E584C]">
                Nenhum produto cadastrado neste setor.
              </p>
            ) : (
              <ul className="divide-y divide-[#E6DACB]">
                {itensVitrineFiltrados.map((item) => (
                  <LinhaItemVitrine
                    key={item.id}
                    item={item}
                    emOperacao={Boolean(produtosEmOperacao[item.id])}
                    sugestaoPosBalanco={sugestoesPorProduto.get(item.id)}
                    onSolicitar={solicitarReposicao}
                  />
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
