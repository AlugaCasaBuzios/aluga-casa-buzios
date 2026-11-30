import { describe, expect, test } from "vitest";

import { validatePricingCalendarEdit } from "@/lib/pricing/validatePricingCalendarEdit";

const TODAY = "2026-11-30";

describe("validatePricingCalendarEdit", () => {
  test("seleção toda livre e edição válida: tudo aplicável", () => {
    const result = validatePricingCalendarEdit({
      dates: ["2026-12-10", "2026-12-11"],
      today: TODAY,
      airbnbBlockedPeriods: [],
      edit: { price: 500, minimumNights: 2 },
    });

    expect(result).toEqual({
      ok: true,
      applicableDates: ["2026-12-10", "2026-12-11"],
      skippedAirbnbDates: [],
    });
  });

  test("seleção mista livre + ocupada pelo Airbnb: aplica só nas livres, conta as ignoradas", () => {
    const result = validatePricingCalendarEdit({
      dates: ["2026-12-10", "2026-12-11", "2026-12-12"],
      today: TODAY,
      airbnbBlockedPeriods: [
        { startDate: "2026-12-11", endDateExclusive: "2026-12-13" },
      ],
      edit: { price: 500 },
    });

    expect(result).toEqual({
      ok: true,
      applicableDates: ["2026-12-10"],
      skippedAirbnbDates: ["2026-12-11", "2026-12-12"],
    });
  });

  test("toda a seleção ocupada pelo Airbnb: aplicável vazio, nada rejeitado", () => {
    const result = validatePricingCalendarEdit({
      dates: ["2026-12-11", "2026-12-12"],
      today: TODAY,
      airbnbBlockedPeriods: [
        { startDate: "2026-12-11", endDateExclusive: "2026-12-13" },
      ],
      edit: {},
    });

    expect(result).toEqual({
      ok: true,
      applicableDates: [],
      skippedAirbnbDates: ["2026-12-11", "2026-12-12"],
    });
  });

  test("qualquer data passada rejeita a ação inteira, mesmo com outras datas válidas", () => {
    const result = validatePricingCalendarEdit({
      dates: ["2026-11-29", "2026-12-10"],
      today: TODAY,
      airbnbBlockedPeriods: [],
      edit: { price: 500 },
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors[0]).toContain("2026-11-29");
    }
  });

  test("hoje não é considerado passado", () => {
    const result = validatePricingCalendarEdit({
      dates: [TODAY],
      today: TODAY,
      airbnbBlockedPeriods: [],
      edit: { price: 500 },
    });

    expect(result.ok).toBe(true);
  });

  test("preço zero ou negativo rejeita tudo", () => {
    const resultZero = validatePricingCalendarEdit({
      dates: ["2026-12-10"],
      today: TODAY,
      airbnbBlockedPeriods: [],
      edit: { price: 0 },
    });
    expect(resultZero.ok).toBe(false);

    const resultNegative = validatePricingCalendarEdit({
      dates: ["2026-12-10"],
      today: TODAY,
      airbnbBlockedPeriods: [],
      edit: { price: -10 },
    });
    expect(resultNegative.ok).toBe(false);
  });

  test("preço null é válido (significa 'não alterar preço')", () => {
    const result = validatePricingCalendarEdit({
      dates: ["2026-12-10"],
      today: TODAY,
      airbnbBlockedPeriods: [],
      edit: { price: null, minimumNights: 2 },
    });
    expect(result.ok).toBe(true);
  });

  test("estadia mínima fora de 1-30 rejeita tudo", () => {
    const resultZero = validatePricingCalendarEdit({
      dates: ["2026-12-10"],
      today: TODAY,
      airbnbBlockedPeriods: [],
      edit: { minimumNights: 0 },
    });
    expect(resultZero.ok).toBe(false);

    const resultTooHigh = validatePricingCalendarEdit({
      dates: ["2026-12-10"],
      today: TODAY,
      airbnbBlockedPeriods: [],
      edit: { minimumNights: 31 },
    });
    expect(resultTooHigh.ok).toBe(false);

    const resultFractional = validatePricingCalendarEdit({
      dates: ["2026-12-10"],
      today: TODAY,
      airbnbBlockedPeriods: [],
      edit: { minimumNights: 2.5 },
    });
    expect(resultFractional.ok).toBe(false);
  });

  test("estadia mínima nos limites (1 e 30) é válida", () => {
    expect(
      validatePricingCalendarEdit({
        dates: ["2026-12-10"],
        today: TODAY,
        airbnbBlockedPeriods: [],
        edit: { minimumNights: 1 },
      }).ok
    ).toBe(true);

    expect(
      validatePricingCalendarEdit({
        dates: ["2026-12-10"],
        today: TODAY,
        airbnbBlockedPeriods: [],
        edit: { minimumNights: 30 },
      }).ok
    ).toBe(true);
  });

  test("nenhuma data selecionada rejeita tudo", () => {
    const result = validatePricingCalendarEdit({
      dates: [],
      today: TODAY,
      airbnbBlockedPeriods: [],
      edit: {},
    });
    expect(result.ok).toBe(false);
  });
});
