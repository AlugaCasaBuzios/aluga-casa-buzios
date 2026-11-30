import { describe, expect, test } from "vitest";

import {
  applyBlockEdit,
  buildBlockedDayMap,
  collapseDayMapToRanges,
  type BlockRange,
} from "@/lib/availability/manualBlockRanges";

function runEdit(
  existingRanges: BlockRange[],
  dates: string[],
  action: Parameters<typeof applyBlockEdit>[2]
): BlockRange[] {
  const dayMap = buildBlockedDayMap(existingRanges);
  const edited = applyBlockEdit(dayMap, dates, action);
  return collapseDayMapToRanges(edited);
}

describe("buildBlockedDayMap + collapseDayMapToRanges (ida e volta)", () => {
  test("um intervalo simples volta exatamente como entrou", () => {
    const ranges: BlockRange[] = [
      {
        startDate: "2026-12-10",
        endDateExclusive: "2026-12-21",
        reason: "Manutenção",
      },
    ];

    const dayMap = buildBlockedDayMap(ranges);
    expect(collapseDayMapToRanges(dayMap)).toEqual(ranges);
  });
});

describe("desbloqueio parcial (dividir um bloqueio)", () => {
  test("liberar o meio de um bloqueio de 10 a 20 (inclusive) divide em dois, mantendo o motivo", () => {
    // Bloqueio original: dias 10..20 inclusive -> end_date_exclusive = 21.
    const existing: BlockRange[] = [
      {
        startDate: "2026-12-10",
        endDateExclusive: "2026-12-21",
        reason: "Reforma na piscina",
      },
    ];

    // Liberar os dias 14 e 15 (inclusive).
    const result = runEdit(
      existing,
      ["2026-12-14", "2026-12-15"],
      { type: "unblock" }
    );

    expect(result).toEqual([
      {
        startDate: "2026-12-10",
        endDateExclusive: "2026-12-14",
        reason: "Reforma na piscina",
      },
      {
        startDate: "2026-12-16",
        endDateExclusive: "2026-12-21",
        reason: "Reforma na piscina",
      },
    ]);
  });

  test("liberar uma ponta do bloqueio encurta o intervalo, sem dividir", () => {
    const existing: BlockRange[] = [
      {
        startDate: "2026-12-10",
        endDateExclusive: "2026-12-21",
        reason: "Reforma",
      },
    ];

    const result = runEdit(existing, ["2026-12-10", "2026-12-11"], {
      type: "unblock",
    });

    expect(result).toEqual([
      {
        startDate: "2026-12-12",
        endDateExclusive: "2026-12-21",
        reason: "Reforma",
      },
    ]);
  });

  test("liberar o bloqueio inteiro não deixa nenhum intervalo", () => {
    const existing: BlockRange[] = [
      {
        startDate: "2026-12-10",
        endDateExclusive: "2026-12-13",
        reason: "Reforma",
      },
    ];

    const result = runEdit(
      existing,
      ["2026-12-10", "2026-12-11", "2026-12-12"],
      { type: "unblock" }
    );

    expect(result).toEqual([]);
  });
});

describe("fusão de bloqueios vizinhos", () => {
  test("bloquear dias adjacentes com o MESMO motivo junta num período só", () => {
    const existing: BlockRange[] = [
      {
        startDate: "2026-12-10",
        endDateExclusive: "2026-12-13",
        reason: "Manutenção",
      },
    ];

    // Bloquear 13 e 14 com o mesmo motivo - adjacente ao bloqueio existente.
    const result = runEdit(
      existing,
      ["2026-12-13", "2026-12-14"],
      { type: "block", reason: "Manutenção" }
    );

    expect(result).toEqual([
      {
        startDate: "2026-12-10",
        endDateExclusive: "2026-12-15",
        reason: "Manutenção",
      },
    ]);
  });

  test("bloquear dias adjacentes com motivo DIFERENTE não junta", () => {
    const existing: BlockRange[] = [
      {
        startDate: "2026-12-10",
        endDateExclusive: "2026-12-13",
        reason: "Manutenção",
      },
    ];

    const result = runEdit(
      existing,
      ["2026-12-13", "2026-12-14"],
      { type: "block", reason: "Reserva via WhatsApp" }
    );

    expect(result).toEqual([
      {
        startDate: "2026-12-10",
        endDateExclusive: "2026-12-13",
        reason: "Manutenção",
      },
      {
        startDate: "2026-12-13",
        endDateExclusive: "2026-12-15",
        reason: "Reserva via WhatsApp",
      },
    ]);
  });

  test("bloquear por cima de parte de um bloqueio com motivo diferente substitui só os dias selecionados", () => {
    // Bloqueio existente: 10 a 20 (inclusive), motivo A.
    const existing: BlockRange[] = [
      {
        startDate: "2026-12-10",
        endDateExclusive: "2026-12-21",
        reason: "Motivo A",
      },
    ];

    // Re-bloquear só 14 e 15 com motivo B.
    const result = runEdit(
      existing,
      ["2026-12-14", "2026-12-15"],
      { type: "block", reason: "Motivo B" }
    );

    expect(result).toEqual([
      {
        startDate: "2026-12-10",
        endDateExclusive: "2026-12-14",
        reason: "Motivo A",
      },
      {
        startDate: "2026-12-14",
        endDateExclusive: "2026-12-16",
        reason: "Motivo B",
      },
      {
        startDate: "2026-12-16",
        endDateExclusive: "2026-12-21",
        reason: "Motivo A",
      },
    ]);
  });

  test("bloquear um intervalo novo, sem nenhum bloqueio existente perto", () => {
    const result = runEdit(
      [],
      ["2026-12-01", "2026-12-02", "2026-12-03"],
      { type: "block", reason: "Reserva direta" }
    );

    expect(result).toEqual([
      {
        startDate: "2026-12-01",
        endDateExclusive: "2026-12-04",
        reason: "Reserva direta",
      },
    ]);
  });
});
