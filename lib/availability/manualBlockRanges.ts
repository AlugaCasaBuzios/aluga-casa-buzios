/**
 * Divisão e fusão de bloqueios manuais (manual_availability_blocks),
 * usado pelo calendário de preços editável para:
 *
 * - dividir um bloqueio ao liberar só o meio dele
 *   (ex.: bloqueio 10-20, liberar 14-15 -> 10-13 e 16-20);
 * - juntar bloqueios vizinhos com o mesmo motivo num período só;
 * - sobrescrever parte de um bloqueio com motivo diferente sem
 *   afetar o resto dele.
 *
 * Em vez de manipular os intervalos (start_date/end_date_exclusive)
 * diretamente com aritmética de casos, representa o estado bloqueado
 * como um mapa dia -> motivo, aplica a edição nesse mapa, e recompõe
 * o resultado nos intervalos mínimos possíveis (dias consecutivos com
 * o mesmo motivo formam um intervalo só). Isso faz divisão e fusão
 * caírem da mesma lógica central, sem casos especiais.
 *
 * Função pura, sem I/O - a server action compara o resultado com as
 * linhas ativas atuais no banco para decidir o que desativar/inserir.
 */

export interface BlockRange {
  startDate: string;
  endDateExclusive: string;
  reason: string | null;
}

export type BlockEditAction =
  | { type: "block"; reason: string | null }
  | { type: "unblock" };

function addDaysToDateOnly(date: string, days: number): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

function enumerateDates(
  startDate: string,
  endDateExclusive: string
): string[] {
  const dates: string[] = [];
  let current = startDate;

  while (current < endDateExclusive) {
    dates.push(current);
    current = addDaysToDateOnly(current, 1);
  }

  return dates;
}

/**
 * Constrói o mapa dia -> motivo a partir dos intervalos ativos
 * atuais. Dias fora de qualquer intervalo simplesmente não aparecem
 * no mapa (estão livres).
 */
export function buildBlockedDayMap(
  ranges: BlockRange[]
): Map<string, string | null> {
  const dayMap = new Map<string, string | null>();

  for (const range of ranges) {
    for (const date of enumerateDates(
      range.startDate,
      range.endDateExclusive
    )) {
      dayMap.set(date, range.reason);
    }
  }

  return dayMap;
}

/**
 * Aplica a edição (bloquear com um motivo, ou desbloquear) às datas
 * dadas, sobre uma cópia do mapa - nunca muta o mapa recebido.
 */
export function applyBlockEdit(
  dayMap: Map<string, string | null>,
  dates: string[],
  action: BlockEditAction
): Map<string, string | null> {
  const result = new Map(dayMap);

  for (const date of dates) {
    if (action.type === "block") {
      result.set(date, action.reason);
    } else {
      result.delete(date);
    }
  }

  return result;
}

/**
 * Recompõe um mapa dia -> motivo nos intervalos contínuos mínimos:
 * dias consecutivos com o mesmo motivo (inclusive null) formam um
 * único BlockRange.
 */
export function collapseDayMapToRanges(
  dayMap: Map<string, string | null>
): BlockRange[] {
  const sortedDates = Array.from(dayMap.keys()).sort();
  const ranges: BlockRange[] = [];

  let rangeStart: string | null = null;
  let rangeReason: string | null = null;
  let previousDate: string | null = null;

  for (const date of sortedDates) {
    const reason = dayMap.get(date) ?? null;

    const isContinuation =
      rangeStart !== null &&
      previousDate !== null &&
      reason === rangeReason &&
      date === addDaysToDateOnly(previousDate, 1);

    if (!isContinuation) {
      if (rangeStart !== null && previousDate !== null) {
        ranges.push({
          startDate: rangeStart,
          endDateExclusive: addDaysToDateOnly(previousDate, 1),
          reason: rangeReason,
        });
      }

      rangeStart = date;
      rangeReason = reason;
    }

    previousDate = date;
  }

  if (rangeStart !== null && previousDate !== null) {
    ranges.push({
      startDate: rangeStart,
      endDateExclusive: addDaysToDateOnly(previousDate, 1),
      reason: rangeReason,
    });
  }

  return ranges;
}
