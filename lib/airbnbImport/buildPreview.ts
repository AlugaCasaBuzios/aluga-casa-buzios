import { isCleaningCategory } from "@/lib/ownerReportFinancial";

import type { AirbnbCsvRow } from "./parseAirbnbCsv";

export type ExistingEntry = {
  property_id: string;
  entry_type: string;
  category: string;
  entry_date: string;
  amount: number | string;
  reservation_reference: string | null;
};

export type PreviewStatus =
  | "new"
  | "future"
  | "check"
  | "cleaning"
  | "duplicate"
  | "blocked";

export type PreviewRow = AirbnbCsvRow & {
  status: PreviewStatus;
  note: string;
  /** Taxa de limpeza sugerida para lançar como despesa. */
  cleaningSuggested: number;
  /** Já existe faxina com o código desta reserva. */
  cleaningExists: boolean;
  /** Receita já lançada que ficou sem faxina. */
  revenueEntry: { propertyId: string; entryDate: string } | null;
};

const DAY = 24 * 60 * 60 * 1000;

const sameAmount = (a: number, b: number) => Math.abs(a - b) < 0.005;

const hasCode = (entry: ExistingEntry, code: string) =>
  code !== "" &&
  (entry.reservation_reference ?? "").toUpperCase().includes(code);

function classify(
  row: AirbnbCsvRow,
  existing: ExistingEntry[],
  today: string
): { status: PreviewStatus; note: string } {
  if (row.kind === "other") {
    return {
      status: "blocked",
      note: "Não é reserva. Se afetar o proprietário, lance manualmente.",
    };
  }

  if (row.problem || row.amount === null || !row.payoutDate) {
    return { status: "blocked", note: row.problem ?? "Linha incompleta." };
  }

  const amount = row.amount;
  const payoutDate = row.payoutDate;

  const sameCode = existing.filter((entry) => hasCode(entry, row.code));

  if (sameCode.some((entry) => sameAmount(Number(entry.amount), amount))) {
    return { status: "duplicate", note: "Já lançada no site." };
  }

  if (sameCode.length > 0) {
    return {
      status: "check",
      note: "Código já lançado com outro valor. Pode ser alteração ou outra parcela.",
    };
  }

  // Lançamentos manuais antigos podem ter o nome do hóspede, não o código.
  const similar = existing.some(
    (entry) =>
      sameAmount(Number(entry.amount), amount) &&
      Math.abs(Date.parse(entry.entry_date) - Date.parse(payoutDate)) <= 7 * DAY
  );

  if (similar) {
    return {
      status: "check",
      note: "Há uma receita de mesmo valor em data próxima. Pode já ter sido lançada à mão.",
    };
  }

  if (
    row.grossAmount !== null &&
    row.serviceFee !== null &&
    Math.abs(row.grossAmount - row.serviceFee - amount) > 0.02
  ) {
    return {
      status: "check",
      note: "O valor não bate com ganhos brutos menos a taxa do Airbnb.",
    };
  }

  if (payoutDate > today) {
    return {
      status: "future",
      note: "Pagamento previsto: ainda pode mudar ou ser cancelado.",
    };
  }

  return { status: "new", note: "Pronta para lançar." };
}

export function buildPreview(
  rows: AirbnbCsvRow[],
  existing: ExistingEntry[],
  today: string
): PreviewRow[] {
  const seen = new Set<string>();
  const revenue = existing.filter((entry) => entry.entry_type === "revenue");
  const cleanings = existing.filter(
    (entry) =>
      entry.entry_type === "expense" && isCleaningCategory(entry.category)
  );

  return rows.map((row) => {
    const cleaningExists = cleanings.some((entry) => hasCode(entry, row.code));
    const base = {
      ...row,
      cleaningExists,
      cleaningSuggested: cleaningExists ? 0 : Math.max(row.cleaningFee ?? 0, 0),
      revenueEntry: null,
    };
    const key = [row.code, row.payoutDate, row.amount].join("|");

    if (row.kind === "reservation" && !row.problem && seen.has(key)) {
      return {
        ...base,
        cleaningSuggested: 0,
        status: "duplicate",
        note: "Linha repetida no arquivo.",
      };
    }

    seen.add(key);
    const result = classify(row, revenue, today);

    if (result.status === "duplicate" && base.cleaningSuggested > 0) {
      const entry = revenue.find(
        (item) =>
          hasCode(item, row.code) &&
          sameAmount(Number(item.amount), row.amount ?? 0)
      );

      if (entry) {
        return {
          ...base,
          status: "cleaning",
          note: "Reserva já lançada, sem faxina com este código. Marque para lançar só a faxina, se ainda não lançou à mão.",
          revenueEntry: {
            propertyId: entry.property_id,
            entryDate: entry.entry_date.slice(0, 10),
          },
        };
      }
    }

    return { ...base, ...result };
  });
}

export const isImportable = (status: PreviewStatus) =>
  status === "new" ||
  status === "future" ||
  status === "check" ||
  status === "cleaning";
