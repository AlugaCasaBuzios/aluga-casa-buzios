import { describe, expect, it } from "vitest";

import { buildPreview } from "./buildPreview";
import {
  buildReservationDescription,
  parseAirbnbAmount,
  parseAirbnbCsv,
} from "./parseAirbnbCsv";

const HEADER =
  "Data,Tipo,Código de confirmação,Data de início,Data de término,Hóspede,Anúncio,Moeda,Valor,Taxa de serviço,Taxa de limpeza,Ganhos brutos";
const line = (over: Partial<Record<"date" | "type" | "code" | "value" | "currency", string>> = {}) =>
  `${over.date ?? "12/20/2026"},${over.type ?? "Reserva"},${over.code ?? "HMTESTE001"},12/19/2026,12/22/2026,Maria Teste,"Casa, com vírgula",${over.currency ?? "BRL"},${over.value ?? "1000.00"},"1.234,50",200.00,2234.50`;
const TODAY = "2026-12-30";

function preview(lines: string[], existing: Parameters<typeof buildPreview>[1] = []) {
  const parsed = parseAirbnbCsv(`\uFEFF${[HEADER, ...lines].join("\n")}\n`);
  if (!parsed.ok) throw new Error(parsed.error);
  return buildPreview(parsed.rows, existing, TODAY);
}

describe("importação do CSV do Airbnb", () => {
  it("lê os formatos de valor e recusa o ambíguo", () => {
    expect(parseAirbnbAmount("12718.72")).toBe(12718.72);
    expect(parseAirbnbAmount("2.832,28")).toBe(2832.28);
    expect(parseAirbnbAmount("805,01")).toBe(805.01);
    expect(parseAirbnbAmount("-900.00")).toBe(-900);
    expect(parseAirbnbAmount("1.234")).toBeNull();
    expect(parseAirbnbAmount("")).toBeNull();
  });

  it("interpreta mês/dia/ano e monta a descrição", () => {
    const [row] = preview([line()]);
    expect(row).toMatchObject({
      status: "new",
      payoutDate: "2026-12-20",
      listing: "Casa, com vírgula",
      amount: 1000,
      serviceFee: 1234.5,
    });
    expect(buildReservationDescription(row)).toBe("Reserva Maria — 19/12 a 22/12/2026");
  });

  it("separa futuras, ajustes e outras moedas", () => {
    const rows = preview([
      line({ date: "01/15/2027" }),
      line({ type: "Ajuste de Resolução", value: "-900.00", code: "HMB" }),
      line({ currency: "USD", code: "HMC" }),
    ]);
    expect(rows.map((row) => row.status)).toEqual(["future", "blocked", "blocked"]);
  });

  it("não duplica por código nem linha repetida", () => {
    const existing = [{ property_id: "casa-a", entry_type: "revenue", category: "Reserva", entry_date: "2026-12-21", amount: "1000.00", reservation_reference: "hmteste001" }];
    expect(preview([line()], existing)[0]).toMatchObject({
      status: "cleaning",
      revenueEntry: { propertyId: "casa-a", entryDate: "2026-12-21" },
    });
    const faxina = { property_id: "casa-a", entry_type: "expense", category: "Faxina", entry_date: "2026-12-21", amount: 200, reservation_reference: "HMTESTE001" };
    expect(preview([line()], [...existing, faxina])[0].status).toBe("duplicate");
    expect(preview([line(), line()]).map((row) => row.status)).toEqual(["new", "duplicate"]);
  });

  it("pede conferência quando muda o valor ou parece lançamento manual", () => {
    expect(preview([line()], [{ property_id: "casa-a", entry_type: "revenue", category: "Reserva", entry_date: "2026-12-20", amount: 900, reservation_reference: "HMTESTE001" }])[0].status).toBe("check");
    expect(preview([line()], [{ property_id: "casa-a", entry_type: "revenue", category: "Reserva", entry_date: "2026-12-22", amount: 1000, reservation_reference: "Maria" }])[0].status).toBe("check");
  });

  it("recusa arquivo que não é do Airbnb", () => {
    expect(parseAirbnbCsv("a,b\n1,2").ok).toBe(false);
  });
});
