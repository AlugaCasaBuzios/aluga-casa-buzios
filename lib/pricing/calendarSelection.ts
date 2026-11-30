/**
 * Funções puras de seleção de datas para o calendário de preços
 * editável (/admin/precos/[propertyId]). Sem I/O, sem dependência do
 * Supabase - só matemática de datas, testável isoladamente.
 */

function addDaysToDateOnly(date: string, days: number): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

/**
 * Seleção de um único dia (clique simples) - substitui qualquer
 * seleção anterior, como no calendário de anfitrião do Airbnb.
 */
export function selectSingleDate(date: string): string[] {
  return [date];
}

/**
 * Intervalo entre duas datas, inclusive nas duas pontas. Funciona
 * tanto para "clique no início, depois clique no fim" quanto para
 * "clique e arrasta" (a UI chama isto continuamente com a data âncora
 * e a data sob o cursor).
 */
export function buildDateRange(
  dateA: string,
  dateB: string
): string[] {
  const [start, end] = dateA <= dateB ? [dateA, dateB] : [dateB, dateA];

  const dates: string[] = [];
  let current = start;

  while (current <= end) {
    dates.push(current);
    current = addDaysToDateOnly(current, 1);
  }

  return dates;
}

/**
 * Todas as datas de um mês que caem num dia da semana específico
 * (0 = domingo ... 6 = sábado) - usado para "clicar no cabeçalho do
 * dia da semana seleciona todas as sextas do mês", por exemplo.
 */
export function selectWeekdayColumnInMonth(
  year: number,
  month: number,
  weekday: number
): string[] {
  const daysInMonth = new Date(
    Date.UTC(year, month, 0)
  ).getUTCDate();

  const dates: string[] = [];

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateString = `${year}-${String(month).padStart(
      2,
      "0"
    )}-${String(day).padStart(2, "0")}`;

    const weekdayOfDate = new Date(
      `${dateString}T00:00:00Z`
    ).getUTCDay();

    if (weekdayOfDate === weekday) {
      dates.push(dateString);
    }
  }

  return dates;
}

/**
 * Compara uma data (YYYY-MM-DD) contra "hoje" (também YYYY-MM-DD,
 * normalmente vindo de getTodayInBuzios()). Comparação de string
 * funciona porque o formato é sempre YYYY-MM-DD de largura fixa.
 */
export function isPastDate(date: string, today: string): boolean {
  return date < today;
}
