/**
 * Utilitários de data no fuso local do dispositivo.
 * Evita deslocamento de dia causado por toISOString() em horários noturnos.
 */

function doisDigitos(n: number): string {
  return String(n).padStart(2, '0');
}

/** Data local no formato YYYY-MM-DD. */
export function dataLocalIso(data: Date = new Date()): string {
  return `${data.getFullYear()}-${doisDigitos(data.getMonth() + 1)}-${doisDigitos(
    data.getDate()
  )}`;
}

/** Converte um timestamp ISO (UTC) para o dia local YYYY-MM-DD. */
export function diaLocalDeIso(iso: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return iso.slice(0, 10);
  return dataLocalIso(data);
}

/** Primeiro dia do mês local corrente (YYYY-MM-01). */
export function primeiroDiaMesLocalIso(data: Date = new Date()): string {
  return `${dataLocalIso(data).slice(0, 7)}-01`;
}

/** Soma ou subtrai dias a partir de uma data YYYY-MM-DD no fuso local. */
export function deslocarDiasLocalIso(dataYmd: string, deltaDias: number): string {
  const [ano, mes, dia] = dataYmd.split('-').map(Number);
  const dt = new Date(ano, (mes || 1) - 1, (dia || 1) + deltaDias, 12, 0, 0);
  return dataLocalIso(dt);
}

/** Início da janela semanal (últimos 7 dias incluindo a data de referência). */
export function inicioSemanaLocalIso(dataYmd: string): string {
  return deslocarDiasLocalIso(dataYmd, -6);
}

/** Formata YYYY-MM-DD como DD/MM/AAAA. */
export function formatarDataBr(dataYmd: string): string {
  const limpo = diaLocalDeIso(dataYmd);
  const [ano, mes, dia] = limpo.split('-');
  if (!ano || !mes || !dia) return limpo;
  return `${dia}/${mes}/${ano}`;
}

/** Formata YYYY-MM-DD como DD/MM. */
export function formatarDiaMesBr(dataYmd: string): string {
  const limpo = diaLocalDeIso(dataYmd);
  const [, mes, dia] = limpo.split('-');
  if (!mes || !dia) return limpo;
  return `${dia}/${mes}`;
}

/**
 * Formata um timestamp ISO (ou Date) no fuso horário local como "dd/MM/yyyy às HH:mm"
 * utilizando Intl.DateTimeFormat('pt-BR', ...).
 */
export function formatarDataHoraBr(isoOuData: string | Date): string {
  const dt = isoOuData instanceof Date ? isoOuData : new Date(isoOuData);
  if (Number.isNaN(dt.getTime())) {
    return typeof isoOuData === 'string' ? formatarDataBr(isoOuData) : '';
  }

  const partes = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(dt);

  const mapa: Record<string, string> = {};
  for (const parte of partes) {
    if (parte.type !== 'literal') {
      mapa[parte.type] = parte.value;
    }
  }

  const dia = mapa.day ?? doisDigitos(dt.getDate());
  const mes = mapa.month ?? doisDigitos(dt.getMonth() + 1);
  const ano = mapa.year ?? String(dt.getFullYear());
  const horaBruta = mapa.hour ?? doisDigitos(dt.getHours());
  const hora = horaBruta === '24' ? '00' : horaBruta;
  const minuto = mapa.minute ?? doisDigitos(dt.getMinutes());

  return `${dia}/${mes}/${ano} às ${hora}:${minuto}`;
}

/**
 * Formata apenas o horário local "HH:mm" a partir de um timestamp ISO ou Date.
 */
export function formatarHoraBr(isoOuData: string | Date): string {
  const dt = isoOuData instanceof Date ? isoOuData : new Date(isoOuData);
  if (Number.isNaN(dt.getTime())) {
    return '--:--';
  }

  const partes = new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(dt);

  let horaBruta = '';
  let minuto = '';
  for (const parte of partes) {
    if (parte.type === 'hour') horaBruta = parte.value;
    if (parte.type === 'minute') minuto = parte.value;
  }

  const hora =
    (horaBruta || doisDigitos(dt.getHours())) === '24'
      ? '00'
      : horaBruta || doisDigitos(dt.getHours());
  const min = minuto || doisDigitos(dt.getMinutes());

  return `${hora}:${min}`;
}

/**
 * Formata o cabeçalho de agrupamento por data sem travessão:
 * - "Hoje, DD/MM/AAAA"
 * - "Ontem, DD/MM/AAAA"
 * - "DD/MM/AAAA" (datas anteriores)
 */
export function formatarRotuloGrupoDataBr(
  isoOuYmd: string,
  referenciaHoje: Date = new Date()
): string {
  const diaYmd = diaLocalDeIso(isoOuYmd);
  const hojeYmd = dataLocalIso(referenciaHoje);
  const ontemYmd = deslocarDiasLocalIso(hojeYmd, -1);
  const dataBr = formatarDataBr(diaYmd);

  if (diaYmd === hojeYmd) {
    return `Hoje, ${dataBr}`;
  }
  if (diaYmd === ontemYmd) {
    return `Ontem, ${dataBr}`;
  }
  return dataBr;
}
