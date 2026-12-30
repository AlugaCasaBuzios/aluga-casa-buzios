import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  role: "admin",
  revenue: [] as Record<string, unknown>[],
  inserted: [] as Record<string, unknown>[],
  linksFail: false,
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
}));
vi.mock("@/lib/supabaseServer", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { role: state.role, active: true }, error: null }),
        }),
      }),
    }),
  }),
}));
vi.mock("@/lib/supabaseAdmin", () => ({
  createSupabaseAdminClient: () => ({
    from: (table: string) => {
      if (table === "property_financial_entries") {
        const query = {
          select: () => query,
          eq: () => query,
          order: () => query,
          range: async () => ({ data: [...state.revenue], error: null }),
          insert: async (rows: Record<string, unknown>[]) => {
            state.inserted.push(...rows);
            state.revenue.push(...rows);
            return { error: null };
          },
        };
        return query;
      }
      if (table === "property_catalog") {
        return { select: async () => ({ data: [{ id: "casa-a" }], error: null }) };
      }
      const error = state.linksFail ? { message: "sem tabela" } : null;
      return {
        select: async () => ({ data: error ? null : [], error }),
        upsert: async () => ({ error }),
      };
    },
  }),
}));

import { calculateOwnerReportFinancial, type FinancialEntryForReport } from "@/lib/ownerReportFinancial";

import { confirmAirbnbImport, previewAirbnbImport } from "./actions";

const csvText = [
  "Data,Tipo,Código de confirmação,Data de início,Data de término,Hóspede,Anúncio,Moeda,Valor,Taxa de limpeza",
  "12/20/2020,Reserva,HMT1,12/19/2020,12/22/2020,Maria Teste,Casa A,BRL,1000.00,200.00",
].join("\n");
const input = { csvText, lines: [2], links: { "Casa A": "casa-a" }, cleaning: { 2: 200 } };

describe("ações da importação do Airbnb", () => {
  beforeEach(() => {
    Object.assign(state, { role: "admin", revenue: [], inserted: [], linksFail: false });
  });

  it("grava a reserva e não duplica ao repetir", async () => {
    expect(await confirmAirbnbImport(input)).toMatchObject({ ok: true, imported: 1 });
    expect(state.inserted[0]).toMatchObject({
      property_id: "casa-a",
      entry_date: "2020-12-20",
      entry_type: "revenue",
      channel: "Airbnb",
      amount: 1000,
      reservation_reference: "HMT1",
    });
    expect((await confirmAirbnbImport(input)).ok).toBe(false);
    expect(state.inserted).toHaveLength(2);
  });

  it("desconta a faxina antes da comissão", async () => {
    await confirmAirbnbImport(input);
    expect(state.inserted[1]).toMatchObject({
      property_id: "casa-a", entry_type: "expense", category: "Faxina", amount: 200, deduct_from_owner: false,
    });
    const report = calculateOwnerReportFinancial(state.inserted as FinancialEntryForReport[], 20);
    expect(report).toMatchObject({ commissionBase: 800, commissionAmount: 160, amountDueToManager: 160, netOwnerAmount: 640 });
  });

  it("lança só a faxina que faltou em reserva já importada", async () => {
    await confirmAirbnbImport({ ...input, cleaning: {} });
    expect(state.inserted).toHaveLength(1);
    expect(await confirmAirbnbImport({ ...input, links: {} })).toMatchObject({ ok: true, imported: 0, cleanings: 1 });
    expect(state.inserted[1]).toMatchObject({ category: "Faxina", property_id: "casa-a" });
    expect((await confirmAirbnbImport(input)).ok).toBe(false);
  });

  it("recusa faxina inválida", async () => {
    expect((await confirmAirbnbImport({ ...input, cleaning: { 2: 5000 } })).ok).toBe(false);
    expect(state.inserted).toHaveLength(0);
  });

  it("recusa imóvel inexistente e usuário que não é admin", async () => {
    expect((await confirmAirbnbImport({ ...input, links: { "Casa A": "outra" } })).ok).toBe(false);
    state.role = "staff";
    await expect(previewAirbnbImport(csvText)).rejects.toThrow("redirect:");
    expect(state.inserted).toHaveLength(0);
  });

  it("funciona mesmo sem a tabela de vínculos", async () => {
    state.linksFail = true;
    expect((await previewAirbnbImport(csvText)).ok).toBe(true);
    expect(await confirmAirbnbImport(input)).toMatchObject({ ok: true, linksSaved: false });
  });
});
