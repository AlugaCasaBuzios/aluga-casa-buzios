import { describe, expect, test } from "vitest";

import { calculateDynamicPrice } from "@/lib/pricing/calculateDynamicPrice";
import type { SpecialPricingRule } from "@/app/data/specialPricing";

// 2026-12-05 é sábado; 2026-12-09 é quarta-feira (confirmado por cálculo).
// 2026-11-05 fica 30 dias antes de 2026-12-05 - fora da janela de
// última hora (até 14 dias) e de antecedência (a partir de 90 dias),
// então nenhuma das duas interfere nestes testes.
const SATURDAY = "2026-12-05";
const WEDNESDAY = "2026-12-09";
const REFERENCE_30_DAYS_BEFORE = "2026-11-05";

describe("calculateDynamicPrice - prioridade manual > especial > fim de semana > base", () => {
  test("sem nenhuma regra, sábado sem weekendPrice fica no preço-base (regras automáticas desligadas)", () => {
    const result = calculateDynamicPrice({
      date: SATURDAY,
      basePrice: 1000,
      referenceDate: REFERENCE_30_DAYS_BEFORE,
      dynamicRulesEnabled: false,
    });

    expect(result.priceBeforeDiscount).toBe(1000);
    expect(result.adjustments).toEqual([]);
  });

  test("preço de fim de semana vale mesmo com regras automáticas desligadas", () => {
    const result = calculateDynamicPrice({
      date: SATURDAY,
      basePrice: 1000,
      referenceDate: REFERENCE_30_DAYS_BEFORE,
      dynamicRulesEnabled: false,
      weekendPrice: 800,
    });

    expect(result.priceBeforeDiscount).toBe(800);
    expect(result.adjustments).toEqual([
      {
        type: "weekend",
        label: "Preço de fim de semana",
        valueBefore: 1000,
        valueAfter: 800,
      },
    ]);
  });

  test("preço de fim de semana não se aplica em dia de semana comum", () => {
    const result = calculateDynamicPrice({
      date: WEDNESDAY,
      basePrice: 1000,
      referenceDate: REFERENCE_30_DAYS_BEFORE,
      dynamicRulesEnabled: false,
      weekendPrice: 800,
    });

    expect(result.priceBeforeDiscount).toBe(1000);
    expect(result.adjustments).toEqual([]);
  });

  test("preço de fim de semana substitui SÓ o multiplicador de dia da semana - ocupação continua aplicando por cima", () => {
    const result = calculateDynamicPrice({
      date: SATURDAY,
      basePrice: 1000,
      referenceDate: REFERENCE_30_DAYS_BEFORE,
      dynamicRulesEnabled: true,
      weekendPrice: 800,
      monthlyOccupancy: 0.9, // aciona a regra de ocupação >= 0.85 -> 1.25x
    });

    // 800 (fim de semana) * 1.25 (ocupação) = 1000, sem o multiplicador
    // de sábado (1.25x) que normalmente entraria aqui.
    expect(result.priceBeforeDiscount).toBe(1000);

    const types = result.adjustments.map((adjustment) => adjustment.type);
    expect(types).toEqual(["weekend", "occupancy"]);
    expect(types).not.toContain("weekday");
  });

  test("sem weekendPrice, regras automáticas ligadas aplicam o multiplicador normal de sábado (+25%)", () => {
    const result = calculateDynamicPrice({
      date: SATURDAY,
      basePrice: 1000,
      referenceDate: REFERENCE_30_DAYS_BEFORE,
      dynamicRulesEnabled: true,
    });

    expect(result.priceBeforeDiscount).toBe(1250);
    expect(
      result.adjustments.map((adjustment) => adjustment.type)
    ).toEqual(["weekday"]);
  });

  test("período especial (multiplicador) tem prioridade sobre o preço de fim de semana", () => {
    const specialRule: SpecialPricingRule = {
      id: "feriado-teste",
      name: "Feriado de teste",
      startDate: SATURDAY,
      endDate: SATURDAY,
      multiplier: 1.5,
      minimumNights: 2,
      priority: 10,
      label: "Feriado",
    };

    const result = calculateDynamicPrice({
      date: SATURDAY,
      basePrice: 1000,
      referenceDate: REFERENCE_30_DAYS_BEFORE,
      dynamicRulesEnabled: false,
      weekendPrice: 800,
      specialPricingRules: [specialRule],
    });

    // 1000 * 1.5 = 1500 (período especial), não 800 (fim de semana).
    expect(result.priceBeforeDiscount).toBe(1500);
    expect(result.specialRule?.id).toBe("feriado-teste");
    expect(
      result.adjustments.map((adjustment) => adjustment.type)
    ).toEqual(["special-period"]);
  });

  test("período especial com preço fixo (nightlyPrice) também tem prioridade sobre o fim de semana", () => {
    const specialRule: SpecialPricingRule = {
      id: "reveillon-teste",
      name: "Réveillon de teste",
      startDate: SATURDAY,
      endDate: SATURDAY,
      multiplier: 1,
      nightlyPrice: 5000,
      minimumNights: 5,
      priority: 100,
      label: "Réveillon",
    };

    const result = calculateDynamicPrice({
      date: SATURDAY,
      basePrice: 1000,
      referenceDate: REFERENCE_30_DAYS_BEFORE,
      dynamicRulesEnabled: false,
      weekendPrice: 800,
      specialPricingRules: [specialRule],
    });

    expect(result.priceBeforeDiscount).toBe(5000);
  });

  test("preço manual da data tem prioridade sobre tudo, inclusive sobre o fim de semana", () => {
    const specialRule: SpecialPricingRule = {
      id: "feriado-teste",
      name: "Feriado de teste",
      startDate: SATURDAY,
      endDate: SATURDAY,
      multiplier: 1.5,
      minimumNights: 2,
      priority: 10,
      label: "Feriado",
    };

    const result = calculateDynamicPrice({
      date: SATURDAY,
      basePrice: 1000,
      referenceDate: REFERENCE_30_DAYS_BEFORE,
      dynamicRulesEnabled: false,
      weekendPrice: 800,
      specialPricingRules: [specialRule],
      manualPrice: 1234,
    });

    expect(result.priceBeforeDiscount).toBe(1234);
    expect(result.isManualPrice).toBe(true);
  });

  test("weekendPrice zero, negativo ou não finito é ignorado (cai no comportamento padrão)", () => {
    const resultZero = calculateDynamicPrice({
      date: SATURDAY,
      basePrice: 1000,
      referenceDate: REFERENCE_30_DAYS_BEFORE,
      dynamicRulesEnabled: false,
      weekendPrice: 0,
    });
    expect(resultZero.priceBeforeDiscount).toBe(1000);

    const resultNegative = calculateDynamicPrice({
      date: SATURDAY,
      basePrice: 1000,
      referenceDate: REFERENCE_30_DAYS_BEFORE,
      dynamicRulesEnabled: false,
      weekendPrice: -50,
    });
    expect(resultNegative.priceBeforeDiscount).toBe(1000);
  });

  test("desconto do site continua sendo aplicado por último, por cima do preço de fim de semana", () => {
    const result = calculateDynamicPrice({
      date: SATURDAY,
      basePrice: 1000,
      referenceDate: REFERENCE_30_DAYS_BEFORE,
      dynamicRulesEnabled: false,
      weekendPrice: 800,
      siteDiscountPercent: 10,
    });

    expect(result.priceBeforeDiscount).toBe(800);
    expect(result.finalPrice).toBe(720); // 800 * 0.9
  });
});
