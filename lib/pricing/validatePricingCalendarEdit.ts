/**
 * Validação pura do que o painel lateral do calendário de preços
 * envia. Sem I/O - recebe os períodos bloqueados pelo Airbnb já
 * carregados, não busca nada sozinha.
 *
 * Regra de negócio confirmada: data passada rejeita a ação inteira
 * (a grade nem deveria deixar selecionar essas datas - se acontecer é
 * sinal de bug, não um caso normal). Data ocupada pelo Airbnb NÃO
 * rejeita a ação inteira - é só ignorada, e o chamador informa quantas
 * foram ignoradas.
 */

export interface AirbnbBlockedPeriodInput {
  startDate: string;
  endDateExclusive: string;
}

export interface PricingCalendarEditValues {
  price?: number | null;
  minimumNights?: number | null;
}

export interface ValidatePricingCalendarEditParams {
  dates: string[];
  today: string;
  airbnbBlockedPeriods: AirbnbBlockedPeriodInput[];
  edit: PricingCalendarEditValues;
}

export type ValidatePricingCalendarEditResult =
  | {
      ok: true;
      applicableDates: string[];
      skippedAirbnbDates: string[];
    }
  | {
      ok: false;
      errors: string[];
    };

function isDateInsideAnyPeriod(
  date: string,
  periods: AirbnbBlockedPeriodInput[]
): boolean {
  return periods.some(
    (period) =>
      date >= period.startDate && date < period.endDateExclusive
  );
}

export function validatePricingCalendarEdit(
  params: ValidatePricingCalendarEditParams
): ValidatePricingCalendarEditResult {
  const errors: string[] = [];

  if (params.dates.length === 0) {
    errors.push("Selecione ao menos uma data.");
  }

  if (
    params.edit.price !== undefined &&
    params.edit.price !== null &&
    (!Number.isFinite(params.edit.price) || params.edit.price <= 0)
  ) {
    errors.push("O preço precisa ser maior que zero.");
  }

  if (
    params.edit.minimumNights !== undefined &&
    params.edit.minimumNights !== null &&
    (!Number.isInteger(params.edit.minimumNights) ||
      params.edit.minimumNights < 1 ||
      params.edit.minimumNights > 30)
  ) {
    errors.push(
      "A estadia mínima precisa ser um número inteiro entre 1 e 30."
    );
  }

  const pastDates = params.dates.filter(
    (date) => date < params.today
  );

  if (pastDates.length > 0) {
    errors.push(
      `Não é possível editar datas passadas: ${pastDates.join(", ")}.`
    );
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const applicableDates: string[] = [];
  const skippedAirbnbDates: string[] = [];

  for (const date of params.dates) {
    if (isDateInsideAnyPeriod(date, params.airbnbBlockedPeriods)) {
      skippedAirbnbDates.push(date);
    } else {
      applicableDates.push(date);
    }
  }

  return { ok: true, applicableDates, skippedAirbnbDates };
}
