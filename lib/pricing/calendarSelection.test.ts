import { describe, expect, test } from "vitest";

import {
  buildDateRange,
  isPastDate,
  selectSingleDate,
  selectWeekdayColumnInMonth,
} from "@/lib/pricing/calendarSelection";

describe("selectSingleDate", () => {
  test("devolve um array com só a data clicada", () => {
    expect(selectSingleDate("2026-12-10")).toEqual(["2026-12-10"]);
  });
});

describe("buildDateRange", () => {
  test("intervalo direto, do começo pro fim", () => {
    expect(buildDateRange("2026-12-10", "2026-12-13")).toEqual([
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
    ]);
  });

  test("intervalo invertido (clicou no fim antes do início) dá o mesmo resultado", () => {
    expect(buildDateRange("2026-12-13", "2026-12-10")).toEqual([
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
    ]);
  });

  test("intervalo de um único dia (início === fim)", () => {
    expect(buildDateRange("2026-12-10", "2026-12-10")).toEqual([
      "2026-12-10",
    ]);
  });

  test("intervalo atravessando a virada do mês/ano", () => {
    expect(buildDateRange("2026-12-30", "2027-01-02")).toEqual([
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
  });
});

describe("selectWeekdayColumnInMonth", () => {
  test("todas as sextas de dezembro de 2026", () => {
    // Dezembro de 2026: dia 1 é terça-feira (confirmado por cálculo).
    expect(selectWeekdayColumnInMonth(2026, 12, 5)).toEqual([
      "2026-12-04",
      "2026-12-11",
      "2026-12-18",
      "2026-12-25",
    ]);
  });

  test("todos os domingos de fevereiro de 2027 (ano não bissexto)", () => {
    expect(selectWeekdayColumnInMonth(2027, 2, 0)).toEqual([
      "2027-02-07",
      "2027-02-14",
      "2027-02-21",
      "2027-02-28",
    ]);
  });
});

describe("isPastDate", () => {
  test("data anterior a hoje é passada", () => {
    expect(isPastDate("2026-11-29", "2026-11-30")).toBe(true);
  });

  test("a própria data de hoje não é passada", () => {
    expect(isPastDate("2026-11-30", "2026-11-30")).toBe(false);
  });

  test("data futura não é passada", () => {
    expect(isPastDate("2026-12-01", "2026-11-30")).toBe(false);
  });
});
