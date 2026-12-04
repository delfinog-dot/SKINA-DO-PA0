import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertTriangle,
  BellRing,
  Check,
  CheckCircle2,
  Loader2,
  PackagePlus,
  Pencil,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { useBakery } from '../context/BakeryContext.tsx';
import type { ResultadoOperacaoVitrine } from '../context/BakeryContext.tsx';
import { ProductIcon } from '../components/ui/ProductIcon.tsx';
import { NovoProdutoModal } from '../components/modals/NovoProdutoModal.tsx';
import {
  bloquearTeclasNaoInteiras,
  useDialogAcessivel,
} from '../utils/a11yHooks.ts';
import {
  CATALOGO_SETORES_VITRINE,
  LIMITE_MAXIMO_QUANTIDADE_VITRINE,
  ROTULO_SETOR_VITRINE,
  calcularQuantidadeSugeridaReposicao,
  descreverSugestaoAlertaReposicao,
  extrairQuantidadeReposicaoInput,
  podeGerenciarCatalogoVitrine,
  resolverInputReposicaoCard,
  validarQuantidadeContagemVitrine,
  validarQuantidadeReposicaoVitrine,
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
  podeGerenciarCatalogo: boolean;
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
  onAbrirEdicao: (item: ItemVitrineView) => void;
  onAbrirConfirmacaoRemocao: (item: ItemVitrineView) => void;
}

function CardProdutoVitrine({
  item,
  emOperacao,
  podeGerenciarCatalogo,
  onAtualizarQuantidade,
  onRepor,
  onSolicitar,
  onAbrirEdicao,
  onAbrirConfirmacaoRemocao,
}: CardProdutoProps) {
  const sugestaoReposicao = calcularQuantidadeSugeridaReposicao(item);

  const inputContagemRef = useRef<HTMLInputElement | null>(null);
  const emFocoContagemRef = useRef<boolean>(false);
  const produtoIdAnteriorRef = useRef<string>(item.id);
  const submetendoReposicaoRef = useRef<boolean>(false);

  const [valorDigitado, setValorDigitado] = useState<string>(
    String(item.quantidadeAtual)
  );
  const [qtdReporDigitada, setQtdReporDigitada] = useState<string>(() =>
    String(sugestaoReposicao)
  );
  const [isSubmittingReposicao, setIsSubmittingReposicao] =
    useState<boolean>(false);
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

  // Recalcula o campo "Repor" apenas se o card trocar de produto (item.id),
  // nunca sobrescrevendo o valor personalizado digitado quando saldoAtual muda via Realtime.
  useEffect(() => {
    if (produtoIdAnteriorRef.current !== item.id) {
      const idAnterior = produtoIdAnteriorRef.current;
      produtoIdAnteriorRef.current = item.id;
      setQtdReporDigitada((atual) =>
        resolverInputReposicaoCard({
          produtoIdAnterior: idAnterior,
          produtoIdAtual: item.id,
          inputAtual: atual,
          sugestaoNovoProduto: calcularQuantidadeSugeridaReposicao(item),
        })
      );
    }
  }, [item]);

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
  const sugestaoAlerta = descreverSugestaoAlertaReposicao(item);

  const validacaoContagem = validarQuantidadeContagemVitrine(valorDigitado);
  const contagemInvalida =
    valorDigitado.trim() !== '' && !validacaoContagem.valido;
  const foiAlterado =
    validacaoContagem.valido &&
    validacaoContagem.quantidade !== null &&
    validacaoContagem.quantidade !== item.quantidadeAtual;

  const validacaoRepor = validarQuantidadeReposicaoVitrine(qtdReporDigitada);
  const excedeSaldoMaximoReposicao =
    validacaoRepor.valido &&
    validacaoRepor.quantidade !== null &&
    item.quantidadeAtual + validacaoRepor.quantidade >
      LIMITE_MAXIMO_QUANTIDADE_VITRINE;
  const reporInvalidoVisivel =
    qtdReporDigitada.trim() !== '' &&
    (!validacaoRepor.valido || excedeSaldoMaximoReposicao);
  const qtdReporNum =
    validacaoRepor.valido && !excedeSaldoMaximoReposicao
      ? validacaoRepor.quantidade
      : null;
  const qtdReporValida = qtdReporNum !== null;

  const bloqueado =
    emOperacao || isSubmittingReposicao || acaoAtiva !== null;

  const handleSalvarDigitado = async (e: FormEvent) => {
    e.preventDefault();
    if (
      bloqueado ||
      !validacaoContagem.valido ||
      validacaoContagem.quantidade === null
    ) {
      return;
    }
    setAcaoAtiva('salvar');
    try {
      const res = await onAtualizarQuantidade(
        item.id,
        validacaoContagem.quantidade
      );
      if (!res.ok) {
        setValorDigitado(String(item.quantidadeAtual));
      }
    } finally {
      setAcaoAtiva(null);
    }
  };

  const handleConfirmarReposicao = async (e: FormEvent) => {
    e.preventDefault();
    const quantidadeExata = extrairQuantidadeReposicaoInput(qtdReporDigitada);
    if (
      bloqueado ||
      submetendoReposicaoRef.current ||
      quantidadeExata === null ||
      item.quantidadeAtual + quantidadeExata >
        LIMITE_MAXIMO_QUANTIDADE_VITRINE
    ) {
      return;
    }

    submetendoReposicaoRef.current = true;
    setIsSubmittingReposicao(true);
    setAcaoAtiva('repor');
    try {
      await onRepor(item.id, quantidadeExata);
    } finally {
      submetendoReposicaoRef.current = false;
      setIsSubmittingReposicao(false);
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
      className={`flex w-full max-w-full min-w-0 flex-col gap-3 overflow-hidden rounded-2xl border p-4 shadow-vitra transition-colors ${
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
              <h2 className="text-base font-bold leading-snug break-words text-[#2C1E18]">
                {item.nome}
              </h2>
              <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#6E584C] tabular-nums">
                <span className="break-words">
                  {LABEL_CATEGORIA[item.categoria]}
                </span>
                <span
                  data-testid={`origem-badge-${item.id}`}
                  className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium ${
                    isTerceirizado
                      ? 'bg-[#C86D51]/15 text-[#8F3A20]'
                      : isRevenda
                      ? 'bg-[#EDE0D1] text-[#3D281E]'
                      : 'bg-[#E7F2EA] text-[#2A4C32]'
                  }`}
                >
                  {rotuloOrigem}
                </span>
                <span className="whitespace-nowrap">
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
              {isZerado
                ? 'Zerado'
                : isCritico
                ? 'Crítico'
                : isAtencao
                ? 'Atenção'
                : 'OK'}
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
                className="text-sm font-bold tabular-nums text-[#2C1E18]"
              >
                {item.quantidadeAtual} {item.unidade}
              </strong>
            </span>
            <span>
              {item.faltanteParaIdeal > 0
                ? `Meta: ${item.estoqueIdeal} ${item.unidade}`
                : `Meta: ${item.estoqueIdeal} ${item.unidade}`}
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
                  ? 'border border-[#C86D51]/35 bg-[#C86D51]/12 text-[#8F3A20]'
                  : 'border border-[#3D281E]/15 bg-[#EDE0D1]/80 text-[#3D281E]'
              }`}
            >
              <span>Próxima ação:</span>
              <span className="font-bold tabular-nums">
                {sugestaoAlerta.pedidoManualSemFaltante
                  ? item.tipoAcaoReposicao === 'pedir_compra'
                    ? `Pedir · ${sugestaoAlerta.rotuloAcao}`
                    : sugestaoAlerta.rotuloAcao
                  : item.tipoAcaoReposicao === 'pedir_compra'
                  ? `Pedir +${sugestaoAlerta.quantidadeFaltante} ${item.unidade}`
                  : `Retirar +${sugestaoAlerta.quantidadeFaltante} ${item.unidade}`}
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
                onKeyDown={bloquearTeclasNaoInteiras}
                inputMode="numeric"
                pattern="[0-9]*"
                min={0}
                max={LIMITE_MAXIMO_QUANTIDADE_VITRINE}
                step={1}
                aria-invalid={contagemInvalida}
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
                className={`h-12 min-h-[48px] w-full max-w-full min-w-0 appearance-none rounded-xl border px-3 text-base font-bold tabular-nums text-[#2C1E18] focus:outline-none disabled:opacity-60 md:text-lg ${
                  contagemInvalida
                    ? 'border-[#B53A22] bg-[#FCE8E4] text-[#7F2312] focus:border-[#B53A22]'
                    : 'border-[#DFD2C2] bg-[#F5ECE2] focus:border-[#4A3228] focus:bg-[#FBF6EF]'
                }`}
              />
            </div>

            <button
              type="submit"
              disabled={bloqueado || !foiAlterado}
              data-testid={`vitrine-save-btn-${item.id}`}
              className="flex min-h-[48px] shrink-0 touch-manipulation items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-3.5 text-xs font-semibold text-[#2C1E18] transition-colors hover:bg-[#E8DCCE] disabled:cursor-not-allowed disabled:opacity-45"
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

          {contagemInvalida && (
            <p
              role="alert"
              data-testid={`vitrine-contagem-erro-${item.id}`}
              className="mt-1.5 break-words text-[11px] font-semibold text-[#9A2F1B]"
            >
              {validacaoContagem.acimaDoMaximo
                ? `Limite máximo permitido: ${LIMITE_MAXIMO_QUANTIDADE_VITRINE} ${item.unidade}.`
                : validacaoContagem.erro}
            </p>
          )}
        </form>
      </div>

      {/* Reposição rápida com quantidade editável + sinalização de falta */}
      <div className="min-w-0 space-y-2 border-t border-[#DFD2C2]/70 pt-3">
        <form
          onSubmit={(e) => void handleConfirmarReposicao(e)}
          className="min-w-0 space-y-1.5"
        >
          <div className="flex min-w-0 items-end gap-2">
            <div className="w-20 shrink-0 sm:w-24">
              <label
                htmlFor={`repor-qtd-${item.id}`}
                className="mb-1 block truncate text-[11px] font-semibold text-[#4A3228]"
              >
                Repor ({item.unidade})
              </label>
              <input
                id={`repor-qtd-${item.id}`}
                data-testid={`vitrine-repor-input-${item.id}`}
                type="number"
                onKeyDown={bloquearTeclasNaoInteiras}
                inputMode="numeric"
                pattern="[0-9]*"
                min={1}
                max={LIMITE_MAXIMO_QUANTIDADE_VITRINE}
                step={1}
                aria-invalid={reporInvalidoVisivel}
                disabled={bloqueado}
                value={qtdReporDigitada}
                onChange={(e) => setQtdReporDigitada(e.target.value)}
                className={`h-12 min-h-[48px] w-full max-w-full min-w-0 appearance-none rounded-xl border px-2 text-center text-base font-bold tabular-nums text-[#2C1E18] focus:outline-none disabled:opacity-60 sm:px-2.5 ${
                  reporInvalidoVisivel
                    ? 'border-[#B53A22] bg-[#FCE8E4] text-[#7F2312] focus:border-[#B53A22]'
                    : 'border-[#DFD2C2] bg-[#F5ECE2] focus:border-[#4A3228] focus:bg-[#FBF6EF]'
                }`}
              />
            </div>

            <button
              type="submit"
              disabled={bloqueado || !qtdReporValida}
              data-testid={`vitrine-repor-btn-${item.id}`}
              className="flex min-h-[48px] min-w-0 flex-1 touch-manipulation items-center justify-center gap-1.5 rounded-xl bg-[#4A3228] px-3 py-2 text-center text-xs font-semibold leading-tight text-[#FAF4EC] transition-colors hover:bg-[#3D281E] disabled:cursor-not-allowed disabled:opacity-45 sm:whitespace-nowrap"
            >
              {isSubmittingReposicao ||
              acaoAtiva === 'repor' ||
              (emOperacao && acaoAtiva === null) ? (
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
          </div>

          {reporInvalidoVisivel && (
            <p
              role="alert"
              data-testid={`vitrine-repor-erro-${item.id}`}
              className="break-words text-[11px] font-semibold text-[#9A2F1B]"
            >
              {validacaoRepor.acimaDoMaximo
                ? `Máximo por reposição: ${LIMITE_MAXIMO_QUANTIDADE_VITRINE} ${item.unidade}.`
                : excedeSaldoMaximoReposicao
                ? `Saldo total não pode ultrapassar ${LIMITE_MAXIMO_QUANTIDADE_VITRINE} ${item.unidade}.`
                : validacaoRepor.erro}
            </p>
          )}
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

        {podeGerenciarCatalogo && (
          <div className="grid min-w-0 grid-cols-2 gap-2 border-t border-[#DFD2C2]/70 pt-2.5">
            <button
              type="button"
              disabled={bloqueado}
              onClick={() => onAbrirEdicao(item)}
              data-testid={`vitrine-editar-btn-${item.id}`}
              className="flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-2.5 py-2 text-xs font-semibold text-[#4A3228] transition-colors hover:bg-[#EDE0D1] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Pencil className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Editar</span>
            </button>

            <button
              type="button"
              disabled={bloqueado}
              onClick={() => onAbrirConfirmacaoRemocao(item)}
              data-testid={`vitrine-remover-btn-${item.id}`}
              className="flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 rounded-xl border border-[#B53A22]/30 bg-[#FCE8E4]/75 px-2.5 py-2 text-xs font-semibold text-[#9A2F1B] transition-colors hover:bg-[#FCE8E4] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Remover</span>
            </button>
          </div>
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
    editarProdutoManual,
    removerProdutoVitrine,
    atualizarQuantidadeDireta,
    reporProduto,
    solicitarReposicao,
  } = useBakery();

  const podeGerenciarCatalogo = podeGerenciarCatalogoVitrine(
    perfilAtivo?.papel
  );

  const [filtroStatus, setFiltroStatus] = useState<FiltroStatus>('todos');
  const [filtroCategoria, setFiltroCategoria] =
    useState<FiltroCategoria>('todas');
  const [modalNovoProdutoAberto, setModalNovoProdutoAberto] =
    useState<boolean>(false);
  const [produtoEmEdicaoId, setProdutoEmEdicaoId] = useState<string | null>(
    null
  );
  const [snapshotProdutoEdicao, setSnapshotProdutoEdicao] =
    useState<ItemVitrineView | null>(null);
  const [produtoParaRemover, setProdutoParaRemover] =
    useState<ItemVitrineView | null>(null);
  const [removendoProduto, setRemovendoProduto] = useState<boolean>(false);
  const [erroRemocao, setErroRemocao] = useState<string | null>(null);

  const produtoEmEdicao = useMemo<ItemVitrineView | null>(() => {
    if (!produtoEmEdicaoId) return null;
    return (
      itensVitrine.find((i) => i.id === produtoEmEdicaoId) ??
      snapshotProdutoEdicao
    );
  }, [itensVitrine, produtoEmEdicaoId, snapshotProdutoEdicao]);

  const abrirModalCadastro = () => {
    if (!podeGerenciarCatalogo) return;
    setProdutoEmEdicaoId(null);
    setSnapshotProdutoEdicao(null);
    setModalNovoProdutoAberto(true);
  };

  const abrirModalEdicao = (item: ItemVitrineView) => {
    if (!podeGerenciarCatalogo) return;
    const itemMaisRecente =
      itensVitrine.find((atual) => atual.id === item.id) ?? item;
    setProdutoEmEdicaoId(itemMaisRecente.id);
    setSnapshotProdutoEdicao(itemMaisRecente);
    setModalNovoProdutoAberto(true);
  };

  const abrirConfirmacaoRemocao = (item: ItemVitrineView) => {
    if (!podeGerenciarCatalogo) return;
    setErroRemocao(null);
    setProdutoParaRemover(item);
  };

  const fecharConfirmacaoRemocao = () => {
    if (removendoProduto) return;
    setProdutoParaRemover(null);
    setErroRemocao(null);
  };

  // [ATEN-04] Escape, bloqueio de scroll e retorno de foco na confirmação de remoção
  useDialogAcessivel({
    aberto: Boolean(podeGerenciarCatalogo && produtoParaRemover),
    bloqueado: removendoProduto,
    onFechar: fecharConfirmacaoRemocao,
  });

  const handleConfirmarRemocao = async () => {
    if (!podeGerenciarCatalogo || !produtoParaRemover || removendoProduto) {
      return;
    }
    setErroRemocao(null);
    setRemovendoProduto(true);
    try {
      const res = await removerProdutoVitrine(produtoParaRemover.id);
      if (!res.ok) {
        setErroRemocao(
          res.erro ?? 'Não foi possível remover o produto da vitrine.'
        );
        return;
      }
      setProdutoParaRemover(null);
    } finally {
      setRemovendoProduto(false);
    }
  };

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
      className="w-full max-w-full min-w-0 space-y-4 overflow-x-hidden"
    >
      {/* Cabeçalho operacional enxuto */}
      <div className="flex w-full max-w-full min-w-0 items-center justify-between gap-3">
        <h1
          id="vitrine-heading"
          className="min-w-0 break-words text-lg font-bold tracking-tight text-[#2C1E18] sm:text-xl"
        >
          Vitrine (Frente de Loja)
        </h1>

        {podeGerenciarCatalogo && (
          <button
            type="button"
            onClick={abrirModalCadastro}
            data-testid="open-novo-produto-btn"
            className="inline-flex min-h-[44px] min-w-0 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#4A3228] px-3.5 py-2 text-xs font-semibold text-[#FAF4EC] shadow-vitra transition-colors hover:bg-[#3D281E]"
          >
            <Plus className="h-4 w-4 shrink-0 text-[#E39A81]" />
            <span>Novo Produto</span>
          </button>
        )}
      </div>

      {/* KPIs secos e imediatos (Crítico, Atenção, OK) */}
      <div className="grid w-full max-w-full min-w-0 grid-cols-3 gap-2 sm:gap-3">
        <div className="min-w-0 rounded-2xl border border-[#B53A22]/25 bg-[#FCE8E4] px-3 py-2.5 shadow-vitra sm:px-4 sm:py-3">
          <p className="truncate text-xs font-semibold text-[#9A2F1B]">
            Crítico
          </p>
          <p
            data-testid="summary-criticos-count"
            className="mt-0.5 text-2xl font-bold leading-tight tabular-nums text-[#7F2312]"
          >
            {resumoVitrine.criticos}
          </p>
        </div>

        <div className="min-w-0 rounded-2xl border border-[#B45309]/25 bg-[#FBF0D9] px-3 py-2.5 shadow-vitra sm:px-4 sm:py-3">
          <p className="truncate text-xs font-semibold text-[#92400E]">
            Atenção
          </p>
          <p
            data-testid="summary-atencao-count"
            className="mt-0.5 text-2xl font-bold leading-tight tabular-nums text-[#8A3E07]"
          >
            {resumoVitrine.atencao}
          </p>
        </div>

        <div className="min-w-0 rounded-2xl border border-[#4E7A58]/25 bg-[#E7F2EA] px-3 py-2.5 shadow-vitra sm:px-4 sm:py-3">
          <p className="truncate text-xs font-semibold text-[#3B6244]">OK</p>
          <p
            data-testid="summary-abastecidos-count"
            className="mt-0.5 text-2xl font-bold leading-tight tabular-nums text-[#2A4C32]"
          >
            {resumoVitrine.abastecidos}
          </p>
        </div>
      </div>

      {/* Filtros responsivos (Status + Setor) */}
      <div className="flex w-full max-w-full min-w-0 flex-col gap-2.5 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
        <div
          role="group"
          aria-label="Filtrar por situação da vitrine"
          className="grid w-full max-w-full min-w-0 grid-cols-4 gap-1 rounded-xl border border-[#DFD2C2] bg-[#FBF6EF] px-2 py-1.5 shadow-vitra sm:flex sm:flex-wrap sm:px-3 lg:w-auto"
        >
          {(
            [
              { id: 'todos', label: 'Todos' },
              { id: 'critico', label: 'Crítico' },
              { id: 'atencao', label: 'Atenção' },
              { id: 'abastecido', label: 'OK' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={filtroStatus === tab.id}
              onClick={() => setFiltroStatus(tab.id)}
              className={`flex min-h-[44px] min-w-0 touch-manipulation items-center justify-center rounded-lg px-1 py-1.5 text-center text-xs font-semibold leading-tight whitespace-nowrap transition-colors sm:flex-1 sm:px-3 lg:flex-initial ${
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
          role="group"
          aria-label="Filtrar por setor"
          data-testid="vitrine-filtros-setor"
          className="grid w-full max-w-full min-w-0 grid-cols-2 gap-1.5 rounded-xl border border-[#DFD2C2] bg-[#FBF6EF] px-3 py-1.5 shadow-vitra sm:flex sm:flex-wrap lg:w-auto"
        >
          {(
            [
              { id: 'todas' as const, label: 'Todos' },
              ...CATALOGO_SETORES_VITRINE.map((setor) => ({
                id: setor.id,
                label: setor.rotuloFiltro,
              })),
            ]
          ).map((cat) => (
            <button
              key={cat.id}
              type="button"
              data-testid={`filtro-setor-${cat.id}`}
              aria-pressed={filtroCategoria === cat.id}
              onClick={() => setFiltroCategoria(cat.id)}
              className={`flex min-h-[44px] min-w-0 items-center justify-center rounded-lg px-2.5 py-1.5 text-center text-xs font-semibold leading-tight break-words transition-colors sm:flex-1 sm:whitespace-nowrap sm:px-3 lg:flex-initial ${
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
              podeGerenciarCatalogo={podeGerenciarCatalogo}
              onAtualizarQuantidade={atualizarQuantidadeDireta}
              onRepor={(id, qtd) => reporProduto(id, qtd, 'vitrine')}
              onSolicitar={solicitarReposicao}
              onAbrirEdicao={abrirModalEdicao}
              onAbrirConfirmacaoRemocao={abrirConfirmacaoRemocao}
            />
          ))}
        </div>
      )}

      {podeGerenciarCatalogo && (
        <NovoProdutoModal
          key={
            modalNovoProdutoAberto
              ? `modal-aberto-${produtoEmEdicao?.id ?? 'novo'}`
              : 'modal-fechado'
          }
          aberto={modalNovoProdutoAberto}
          produtoEdicao={produtoEmEdicao}
          onFechar={() => {
            setModalNovoProdutoAberto(false);
            setProdutoEmEdicaoId(null);
            setSnapshotProdutoEdicao(null);
          }}
          onCadastrar={cadastrarProdutoManual}
          onEditar={editarProdutoManual}
          onSolicitarRemocao={(prod) => {
            const alvo =
              itensVitrine.find((i) => i.id === prod.id) ??
              (prod as ItemVitrineView);
            abrirConfirmacaoRemocao(alvo);
          }}
        />
      )}

      {/* Modal de confirmação segura de remoção (exclusivo para Gestão) */}
      {podeGerenciarCatalogo && produtoParaRemover && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirmar-remocao-titulo"
          data-testid="confirmar-remocao-modal"
          className="fixed inset-0 z-50 flex h-[100dvh] max-h-[100dvh] w-full max-w-full items-end justify-center overflow-hidden bg-[#2C1E18]/55 p-0 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur-xs sm:items-center sm:p-4"
        >
          <div className="max-h-[90dvh] w-full max-w-md space-y-4 overflow-x-hidden overflow-y-auto overscroll-contain rounded-t-3xl border border-[#DFD2C2] bg-[#FBF6EF] p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] shadow-vitra-lg sm:rounded-2xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FCE8E4] text-[#B53A22]">
                  <Trash2 className="h-5 w-5" />
                </div>
                <h2
                  id="confirmar-remocao-titulo"
                  className="min-w-0 break-words text-base font-bold text-[#2C1E18]"
                >
                  Remover produto da vitrine?
                </h2>
              </div>

              <button
                type="button"
                disabled={removendoProduto}
                onClick={fecharConfirmacaoRemocao}
                aria-label="Fechar confirmação de remoção"
                className="flex min-h-[44px] min-w-[44px] shrink-0 touch-manipulation items-center justify-center rounded-xl text-[#6E584C] hover:bg-[#EDE0D1] disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="break-words text-sm leading-relaxed text-[#4A3228]">
              Esta ação removerá{' '}
              <strong className="font-semibold text-[#2C1E18]">
                {produtoParaRemover.nome}
              </strong>{' '}
              da vitrine e dos alertas ativos.
            </p>

            {erroRemocao && (
              <div
                role="alert"
                data-testid="confirmar-remocao-erro"
                className="rounded-xl border border-[#B53A22]/40 bg-[#FCE8E4] px-3.5 py-2.5 text-xs font-semibold text-[#9A2F1B]"
              >
                {erroRemocao}
              </div>
            )}

            <div className="flex flex-col-reverse gap-2 border-t border-[#DFD2C2] pt-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={removendoProduto}
                onClick={fecharConfirmacaoRemocao}
                data-testid="cancelar-remocao-btn"
                className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] px-4 text-xs font-semibold text-[#4A3228] transition-colors hover:bg-[#EDE0D1] disabled:opacity-50 sm:w-auto"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={removendoProduto}
                onClick={() => void handleConfirmarRemocao()}
                data-testid="confirmar-remocao-btn"
                className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#B53A22] px-5 text-xs font-semibold text-[#FAF4EC] transition-colors hover:bg-[#9A2F1B] disabled:opacity-60 sm:w-auto"
              >
                {removendoProduto ? (
                  <>
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                    <span>Removendo...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4 shrink-0" />
                    <span>Sim, remover</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
