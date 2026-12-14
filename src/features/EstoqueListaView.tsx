import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
<<<<<<< HEAD
=======
  Eye,
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
  Flame,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useBakery } from '../context/BakeryContext.tsx';
import { ProductIcon } from '../components/ui/ProductIcon.tsx';
import { NovoProdutoModal } from '../components/modals/NovoProdutoModal.tsx';
import {
  CATALOGO_SETORES_VITRINE,
  agruparProdutosPorSetor,
  buscarProdutosPreditivo,
  formatarEquivalenciaBandejaPaes,
  obterIndicadorPicoFabricacaoProduto,
  obterIndicadorValidadeTempoProduto,
  obterOrigemPadraoPorSetor,
  podeGerenciarCatalogoVitrine,
} from '../domain/vitraEngine.ts';
import { useDialogAcessivel } from '../utils/a11yHooks.ts';
import type {
  CategoriaProdutoVitrine,
  ItemVitrineView,
} from '../types/bakery.ts';

type FiltroSetorEstoque = 'todas' | CategoriaProdutoVitrine;
type FiltroSituacaoEstoque = 'todos' | 'alerta' | 'ok';

export function EstoqueListaView() {
  const {
    perfilAtivo,
    carregandoVitrine,
    itensVitrine,
    cadastrarProdutoManual,
    editarProdutoManual,
    removerProdutoVitrine,
    selecionarAba,
  } = useBakery();

  const podeGerenciarCatalogo = podeGerenciarCatalogoVitrine(
    perfilAtivo?.papel
  );

  const [termoBusca, setTermoBusca] = useState<string>('');
  const [filtroSetor, setFiltroSetor] = useState<FiltroSetorEstoque>('todas');
  const [filtroSituacao, setFiltroSituacao] =
    useState<FiltroSituacaoEstoque>('todos');

  const [modalProdutoAberto, setModalProdutoAberto] = useState<boolean>(false);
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
    setModalProdutoAberto(true);
  };

  const abrirModalEdicao = (item: ItemVitrineView) => {
    if (!podeGerenciarCatalogo) return;
    const recente = itensVitrine.find((atual) => atual.id === item.id) ?? item;
    setProdutoEmEdicaoId(recente.id);
    setSnapshotProdutoEdicao(recente);
    setModalProdutoAberto(true);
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
          res.erro ?? 'Não foi possível remover o produto do estoque.'
        );
        return;
      }
      setProdutoParaRemover(null);
    } finally {
      setRemovendoProduto(false);
    }
  };

  const resultadoBusca = useMemo(() => {
    if (!termoBusca.trim()) {
      return { alertaCodigo99: false, idsPermitidos: null as Set<string> | null };
    }
    const busca = buscarProdutosPreditivo(itensVitrine, termoBusca);
    return {
      alertaCodigo99: busca.alertaCodigo99,
      idsPermitidos: new Set(busca.resultados.map((p) => p.id)),
    };
  }, [itensVitrine, termoBusca]);

  const itensFiltrados = useMemo(() => {
    if (resultadoBusca.alertaCodigo99) return [];
    return itensVitrine.filter((item) => {
      if (
        resultadoBusca.idsPermitidos &&
        !resultadoBusca.idsPermitidos.has(item.id)
      ) {
        return false;
      }
      if (filtroSetor !== 'todas' && item.categoria !== filtroSetor) {
        return false;
      }
      const proximoMinimoOuCritico =
        item.status === 'critico' ||
        item.status === 'atencao' ||
        item.quantidadeAtual < item.estoqueIdeal;
      if (filtroSituacao === 'alerta' && !proximoMinimoOuCritico) {
        return false;
      }
      if (filtroSituacao === 'ok' && proximoMinimoOuCritico) {
        return false;
      }
      return true;
    });
  }, [itensVitrine, resultadoBusca, filtroSetor, filtroSituacao]);

  const gruposPorSetor = useMemo(
    () => agruparProdutosPorSetor(itensFiltrados),
    [itensFiltrados]
  );

  return (
    <section
      aria-labelledby="estoque-lista-heading"
      data-testid="estoque-lista-view"
      className="w-full max-w-full min-w-0 space-y-3.5 overflow-x-hidden sm:space-y-4"
    >
<<<<<<< HEAD
      {/* Cabeçalho de Estoque Atual: orientação de uso da tela de Balanço e gestão do catálogo */}
      <div className="flex w-full min-w-0 flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="w-full min-w-0 md:flex-1">
          <h1
            id="estoque-lista-heading"
            className="max-w-full break-words text-lg font-bold tracking-tight text-[#2C1E18] sm:text-xl"
          >
            Estoque Atual
          </h1>
          <p className="mt-0.5 max-w-full break-words text-xs font-medium text-[#4A3228]">
=======
      {/* Cabeçalho: somente consulta para Colaboradoras; Gestão cadastra/edita catálogo */}
      <div className="flex w-full min-w-0 flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="w-full min-w-0 md:flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1
              id="estoque-lista-heading"
              className="max-w-full break-words text-lg font-bold tracking-tight text-[#2C1E18] sm:text-xl"
            >
              Estoque Atual
            </h1>
            <span className="inline-flex max-w-full min-w-0 items-center gap-1 break-words rounded-full border border-[#DFD2C2] bg-[#FBF6EF] px-2.5 py-0.5 text-[11px] font-semibold text-[#6E584C]">
              <Eye className="h-3 w-3 shrink-0" />
              <span className="min-w-0 break-words">Somente consulta</span>
            </span>
          </div>
          <p className="mt-0.5 max-w-full break-words text-xs text-[#6E584C]">
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
            Para ajustar saldos físicos, utilize a tela de Balanço
          </p>
        </div>

        <div className="flex w-full min-w-0 flex-wrap gap-2 md:w-auto md:justify-end">
          {podeGerenciarCatalogo ? (
            <button
              type="button"
              onClick={abrirModalCadastro}
              data-testid="open-novo-produto-btn"
              className="inline-flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#4A3228] px-3.5 py-2 text-xs font-semibold text-[#FAF4EC] shadow-vitra transition-colors hover:bg-[#3D281E] md:flex-none"
            >
              <Plus className="h-4 w-4 shrink-0 text-[#E39A81]" />
              <span>Novo Produto</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => selecionarAba('contagem')}
              className="inline-flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#DFD2C2] bg-[#FBF6EF] px-3 py-2 text-xs font-semibold text-[#4A3228] transition-colors hover:bg-[#EDE0D1] md:flex-none"
            >
              <ClipboardCheck className="h-3.5 w-3.5 shrink-0 text-[#C86D51]" />
              <span className="min-w-0 break-words">Fazer Balanço</span>
            </button>
          )}
        </div>
      </div>

      {/* Busca rápida + Filtro de situação */}
      <div className="flex min-w-0 flex-col gap-2.5 overflow-hidden rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] p-3 shadow-vitra sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E584C]" />
          <input
            type="search"
            value={termoBusca}
            onChange={(e) => setTermoBusca(e.target.value)}
            data-testid="estoque-busca-input"
            placeholder="Buscar por nome ou código..."
            aria-label="Buscar produto no estoque"
            className="h-11 min-h-[44px] w-full min-w-0 rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] pl-10 pr-9 text-sm font-medium text-[#2C1E18] placeholder:text-[#8E786B] focus:border-[#4A3228] focus:bg-[#FBF6EF] focus:outline-none"
          />
          {termoBusca && (
            <button
              type="button"
              onClick={() => setTermoBusca('')}
              aria-label="Limpar busca"
              className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#6E584C] hover:bg-[#EDE0D1]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div
          role="group"
          aria-label="Filtrar por situação"
          className="grid min-w-0 grid-cols-3 gap-1 rounded-xl bg-[#F5ECE2] p-1 sm:w-auto"
        >
          {(
            [
              { id: 'todos', label: 'Todos' },
              { id: 'alerta', label: 'Com alerta' },
              { id: 'ok', label: 'Na meta' },
            ] as const
          ).map((op) => {
            const ativo = filtroSituacao === op.id;
            return (
              <button
                key={op.id}
                type="button"
                aria-pressed={ativo}
                onClick={() => setFiltroSituacao(op.id)}
                className={`inline-flex min-h-[40px] min-w-0 items-center justify-center rounded-lg px-1.5 py-1.5 text-center text-xs font-semibold leading-tight transition-colors sm:px-3 ${
                  ativo
                    ? 'bg-[#4A3228] text-[#FAF4EC]'
                    : 'text-[#6E584C] hover:text-[#2C1E18]'
                }`}
              >
                <span className="min-w-0 break-words whitespace-normal">
                  {op.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filtro prioritário por Setor */}
      <div
        role="group"
        aria-label="Filtrar estoque por setor"
        data-testid="estoque-filtros-setor"
        className="flex w-full max-w-full gap-1.5 overflow-x-auto rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] p-2 shadow-vitra"
      >
        {(
          [
            {
              id: 'todas' as const,
              label: `Todos (${itensVitrine.length})`,
            },
            ...CATALOGO_SETORES_VITRINE.map((s) => ({
              id: s.id,
              label: `${s.rotuloCurto} (${
                itensVitrine.filter((i) => i.categoria === s.id).length
              })`,
            })),
          ]
        ).map((setor) => {
          const ativo = filtroSetor === setor.id;
          return (
            <button
              key={setor.id}
              type="button"
              aria-pressed={ativo}
              data-testid={`estoque-setor-${setor.id}`}
              onClick={() => setFiltroSetor(setor.id)}
              className={`min-h-[40px] shrink-0 touch-manipulation whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors ${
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

      {resultadoBusca.alertaCodigo99 && (
        <div
          role="alert"
          data-testid="estoque-alerta-cod99"
          className="flex items-center gap-2 rounded-2xl border border-[#B53A22]/40 bg-[#FCE8E4] px-4 py-3 text-xs font-semibold text-[#9A2F1B]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#B53A22]" />
          <span>
            Código 99 (Produto Diverso) bloqueado — pesquise pelo nome ou código
            individual do produto.
          </span>
        </div>
      )}

      {/* Lista resumida agrupada por Setor */}
      {carregandoVitrine && itensVitrine.length === 0 ? (
        <div
          role="status"
          aria-live="polite"
          className="flex min-h-[160px] flex-col items-center justify-center gap-3 rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] p-6 text-center shadow-vitra"
        >
          <Loader2 className="h-6 w-6 animate-spin text-[#C86D51]" />
          <p className="text-sm font-medium text-[#6E584C]">
            Carregando lista de estoque...
          </p>
        </div>
      ) : gruposPorSetor.length === 0 ? (
        <div className="rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] p-6 text-center shadow-vitra">
          <p className="text-sm font-medium text-[#6E584C]">
            Nenhum produto encontrado para este filtro.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {gruposPorSetor.map(({ setor, itens }) => (
            <div
              key={setor.id}
              data-testid={`estoque-grupo-${setor.id}`}
              className="overflow-hidden rounded-2xl border border-[#DFD2C2] bg-[#FBF6EF] shadow-vitra"
            >
              {/* Cabeçalho do setor com perfil de giro/validade */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6DACB] bg-[#F6EFE6] px-3.5 py-2.5 sm:px-4">
                <div className="flex min-w-0 items-center gap-2">
                  <h2 className="text-xs font-bold uppercase tracking-wide text-[#2C1E18] sm:text-sm">
                    {setor.rotuloCurto}
                  </h2>
<<<<<<< HEAD
                  <span className="rounded-full bg-[#EDE0D1] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#2C1E18]">
                    {itens.length}
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-[#4A3228]">
=======
                  <span className="rounded-full bg-[#EDE0D1] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#4A3228]">
                    {itens.length}
                  </span>
                </div>
                <span className="text-[11px] font-medium text-[#6E584C]">
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
                  {setor.giroDescricao}
                </span>
              </div>

              {/* Linhas resumidas de consulta rápida (divide-y) */}
              <ul className="divide-y divide-[#E6DACB]">
                {itens.map((item) => {
<<<<<<< HEAD
                  const ehSetorPaes = item.categoria === 'forno';
=======
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
                  const isZerado = item.quantidadeAtual === 0;
                  const isCritico =
                    isZerado || item.quantidadeAtual <= item.estoqueMinimo;
                  const isProximoMinimo =
                    !isCritico &&
                    (item.status === 'atencao' ||
                      item.quantidadeAtual < item.estoqueIdeal);
                  const equivalenciaBandeja =
                    formatarEquivalenciaBandejaPaes(item);
<<<<<<< HEAD
                  const indicadorTempo = ehSetorPaes
                    ? null
                    : obterIndicadorValidadeTempoProduto(item);
                  const indicadorPico = ehSetorPaes
                    ? null
                    : obterIndicadorPicoFabricacaoProduto(item);
                  const origemEfetiva =
                    item.origem ?? obterOrigemPadraoPorSetor(item.categoria);
                  const ehTerceirizado = origemEfetiva === 'terceirizado';
                  const ehRevenda = origemEfetiva === 'revenda';
=======
                  const indicadorTempo =
                    obterIndicadorValidadeTempoProduto(item);
                  const indicadorPico =
                    obterIndicadorPicoFabricacaoProduto(item);
                  const ehTerceirizado =
                    (item.origem ??
                      obterOrigemPadraoPorSetor(item.categoria)) ===
                    'terceirizado';
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e

                  return (
                    <li
                      key={item.id}
                      data-testid={`estoque-row-${item.id}`}
                      className={`flex min-w-0 flex-col gap-2.5 overflow-hidden px-3 py-3 min-[440px]:flex-row min-[440px]:items-center min-[440px]:justify-between sm:px-4 ${
                        isCritico
                          ? 'bg-[#FCE8E4]/45'
                          : isProximoMinimo
                          ? 'bg-[#FBF0D9]/35'
                          : ''
                      }`}
                    >
                      {/* Esquerda: ícone + nome + parâmetros resumidos */}
                      <div className="flex min-w-0 flex-1 items-start gap-2.5">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                            isCritico
<<<<<<< HEAD
                              ? 'bg-[#B53A22]/20 text-[#7F2312]'
                              : isProximoMinimo
                              ? 'bg-[#B45309]/20 text-[#6E3005]'
                              : 'bg-[#DCEEE0] text-[#1F3F26]'
=======
                              ? 'bg-[#B53A22]/15 text-[#9A2F1B]'
                              : isProximoMinimo
                              ? 'bg-[#B45309]/15 text-[#8A3E07]'
                              : 'bg-[#E7F2EA] text-[#3B6244]'
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
                          }`}
                        >
                          <ProductIcon icone={item.icone} className="h-5 w-5" />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                            <span className="min-w-0 break-words whitespace-normal text-sm font-bold leading-snug text-[#2C1E18]">
                              {item.nome}
                            </span>
                            {ehTerceirizado && (
<<<<<<< HEAD
                              <span className="max-w-full break-words whitespace-normal rounded-md border border-[#C86D51]/45 bg-[#FADAD3] px-1.5 py-0.5 text-[10px] font-bold text-[#7F2312]">
                                Terceirizado
                              </span>
                            )}
                            {ehRevenda && ehSetorPaes && (
                              <span className="max-w-full break-words whitespace-normal rounded-md border border-[#8C735F]/50 bg-[#EDE0D1] px-1.5 py-0.5 text-[10px] font-bold text-[#2C1E18]">
                                Revenda
                              </span>
                            )}
                            {isCritico ? (
                              <span
                                data-testid={`estoque-alerta-${item.id}`}
                                className={`inline-flex max-w-full min-w-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                                  isZerado
                                    ? 'border border-[#7F2312] bg-[#9A2F1B] text-white'
                                    : 'border border-[#B53A22]/55 bg-[#FADAD3] text-[#7F2312]'
                                }`}
=======
                              <span className="max-w-full break-words whitespace-normal rounded-md border border-[#C86D51]/35 bg-[#C86D51]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#8F3A20]">
                                Terceirizado
                              </span>
                            )}
                            {isCritico ? (
                              <span
                                data-testid={`estoque-alerta-${item.id}`}
                                className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-full bg-[#FCE8E4] px-2 py-0.5 text-[11px] font-bold text-[#9A2F1B]"
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
                              >
                                <AlertTriangle className="h-3 w-3 shrink-0" />
                                <span className="break-words whitespace-normal">
                                  {isZerado ? 'Zerado' : 'Crítico'}
                                </span>
                              </span>
                            ) : isProximoMinimo ? (
                              <span
                                data-testid={`estoque-alerta-${item.id}`}
<<<<<<< HEAD
                                className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-full border border-[#B45309]/55 bg-[#F7E2B8] px-2 py-0.5 text-[11px] font-bold text-[#6E3005]"
=======
                                className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-full bg-[#FBF0D9] px-2 py-0.5 text-[11px] font-semibold text-[#8A3E07]"
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
                              >
                                <AlertTriangle className="h-3 w-3 shrink-0" />
                                <span className="break-words whitespace-normal">
                                  {item.status === 'atencao'
                                    ? 'Próximo ao mín.'
                                    : 'Abaixo da meta'}
                                </span>
                              </span>
                            ) : (
<<<<<<< HEAD
                              <span
                                aria-label="Estoque na meta"
                                className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-full border border-[#3B6244]/45 bg-[#DCEEE0] px-2 py-0.5 text-[11px] font-bold text-[#1F3F26]"
                              >
                                <CheckCircle2 className="h-3 w-3 shrink-0" />
                                <span>Na meta</span>
                              </span>
                            )}
                          </div>

                          <p className="mt-0.5 min-w-0 break-words whitespace-normal text-xs font-medium tabular-nums text-[#4A3228]">
                            Mín: <strong className="font-bold text-[#2C1E18]">{item.estoqueMinimo} {item.unidade}</strong> · Meta:{' '}
                            <strong className="font-bold text-[#2C1E18]">{item.estoqueIdeal} {item.unidade}</strong>
=======
                              <CheckCircle2
                                aria-label="Estoque na meta"
                                className="h-3.5 w-3.5 shrink-0 text-[#4E7A58]"
                              />
                            )}
                          </div>

                          <p className="mt-0.5 min-w-0 break-words whitespace-normal text-[11px] tabular-nums text-[#6E584C]">
                            Mín: {item.estoqueMinimo} {item.unidade} · Meta:{' '}
                            {item.estoqueIdeal} {item.unidade}
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
                            {item.codigoPdv ? ` · Cód: ${item.codigoPdv}` : ''}
                          </p>
                          {equivalenciaBandeja && (
                            <p
                              data-testid={`estoque-equivalencia-paes-${item.id}`}
<<<<<<< HEAD
                              className="mt-1 inline-flex max-w-full min-w-0 flex-wrap items-center break-words whitespace-normal rounded-lg border border-[#4A3228]/35 bg-[#EDE0D1] px-2.5 py-1 text-xs font-bold tabular-nums text-[#2C1E18]"
=======
                              className="mt-1 inline-flex max-w-full min-w-0 flex-wrap items-center break-words whitespace-normal rounded-md border border-[#C86D51]/30 bg-[#F5ECE2] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#4A3228]"
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
                            >
                              {equivalenciaBandeja}
                            </p>
                          )}

<<<<<<< HEAD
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
                                <span className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-md border border-[#C9B59F] bg-[#EFE4D6] px-1.5 py-0.5 font-semibold text-[#3D281E]">
                                  <Flame className="h-3 w-3 shrink-0 text-[#C86D51]" />
                                  <span className="min-w-0 break-words whitespace-normal">
                                    {indicadorPico.rotuloCurto}
                                  </span>
                                </span>
                              )}
                            </div>
                          )}
=======
                          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5 text-[11px]">
                            <span
                              className={`inline-flex max-w-full min-w-0 items-center gap-1 rounded-md px-1.5 py-0.5 font-medium ${
                                indicadorTempo.exigeConferenciaFrescor
                                  ? 'border border-[#B45309]/35 bg-[#FBF0D9] text-[#8A3E07]'
                                  : 'bg-[#F5ECE2] text-[#6E584C]'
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
                              <span className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-md bg-[#F5ECE2] px-1.5 py-0.5 font-medium text-[#6E584C]">
                                <Flame className="h-3 w-3 shrink-0 text-[#C86D51]" />
                                <span className="min-w-0 break-words whitespace-normal">
                                  {indicadorPico.rotuloCurto}
                                </span>
                              </span>
                            )}
                          </div>
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
                        </div>
                      </div>

                      {/* Direita: quantidade destacada + ações exclusivas da Empresária */}
<<<<<<< HEAD
                      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#E6DACB]/65 pt-2 min-[440px]:justify-end min-[440px]:border-t-0 min-[440px]:pt-0">
=======
                      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#E6DACB]/65 pt-2 min-[440px]:justify-end min-[440px]:border-t-0 min-[440px]:pt-0">
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
                        <div className="text-left min-[440px]:text-right">
                          <span
                            data-testid={`estoque-qtd-${item.id}`}
                            className={`block whitespace-nowrap text-base font-extrabold tabular-nums sm:text-lg ${
                              isCritico
<<<<<<< HEAD
                                ? 'text-[#7F2312]'
                                : isProximoMinimo
                                ? 'text-[#6E3005]'
                                : 'text-[#1F140F]'
                            }`}
                          >
                            {item.quantidadeAtual}{' '}
                            <span className="text-xs font-bold">
=======
                                ? 'text-[#9A2F1B]'
                                : isProximoMinimo
                                ? 'text-[#8A3E07]'
                                : 'text-[#2C1E18]'
                            }`}
                          >
                            {item.quantidadeAtual}{' '}
                            <span className="text-xs font-semibold">
>>>>>>> 9c9d882c6d04cbd63ca53332321ae0aec7bf446e
                              {item.unidade}
                            </span>
                          </span>
                        </div>

                        {podeGerenciarCatalogo && (
                          <div className="flex items-center gap-1.5 min-[440px]:border-l min-[440px]:border-[#E6DACB] min-[440px]:pl-2">
                            <button
                              type="button"
                              onClick={() => abrirModalEdicao(item)}
                              aria-label={`Editar ${item.nome}`}
                              data-testid={`estoque-editar-btn-${item.id}`}
                              className="flex min-h-[44px] min-w-[44px] touch-manipulation items-center justify-center rounded-xl border border-[#DFD2C2] bg-[#F5ECE2] text-[#4A3228] transition-colors hover:bg-[#EDE0D1]"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => abrirConfirmacaoRemocao(item)}
                              aria-label={`Remover ${item.nome}`}
                              data-testid={`estoque-remover-btn-${item.id}`}
                              className="flex min-h-[44px] min-w-[44px] touch-manipulation items-center justify-center rounded-xl border border-[#B53A22]/25 bg-[#FCE8E4]/70 text-[#9A2F1B] transition-colors hover:bg-[#FCE8E4]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}

      {podeGerenciarCatalogo && (
        <NovoProdutoModal
          key={
            modalProdutoAberto
              ? `modal-aberto-${produtoEmEdicao?.id ?? 'novo'}`
              : 'modal-fechado'
          }
          aberto={modalProdutoAberto}
          produtoEdicao={produtoEmEdicao}
          onFechar={() => {
            setModalProdutoAberto(false);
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

      {/* Confirmação de remoção exclusiva para Empresária (Gestão) */}
      {podeGerenciarCatalogo && produtoParaRemover && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirmar-remocao-titulo"
          data-testid="confirmar-remocao-modal"
          className="fixed inset-0 z-50 flex h-[100dvh] max-h-[100dvh] w-full items-end justify-center overflow-hidden bg-[#2C1E18]/55 p-0 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur-xs sm:items-center sm:p-4"
        >
          <div className="max-h-[90dvh] w-full max-w-md min-w-0 space-y-4 overflow-x-hidden overflow-y-auto overscroll-contain rounded-t-3xl border border-[#DFD2C2] bg-[#FBF6EF] p-4 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] shadow-vitra-lg sm:rounded-2xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FCE8E4] text-[#B53A22]">
                  <Trash2 className="h-5 w-5" />
                </div>
                <h2
                  id="confirmar-remocao-titulo"
                  className="min-w-0 break-words text-base font-bold text-[#2C1E18]"
                >
                  Remover produto do catálogo?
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
              Esta ação desativará{' '}
              <strong className="font-semibold text-[#2C1E18]">
                {produtoParaRemover.nome}
              </strong>{' '}
              da lista ativa de estoque e encerrará eventuais alertas abertos.
            </p>

            {erroRemocao && (
              <div
                role="alert"
                data-testid="confirmar-remocao-erro"
                className="min-w-0 break-words rounded-xl border border-[#B53A22]/40 bg-[#FCE8E4] px-3.5 py-2.5 text-xs font-semibold text-[#9A2F1B]"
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
