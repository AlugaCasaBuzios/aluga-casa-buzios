import type { AirbnbCsvRow } from "./parseAirbnbCsv";

export type ExistingRevenue = {
  entry_date: string;
  amount: number | string;
  reservation_reference: string | null;
};

export type PreviewStatus =
  | "new"
  | "future"
  | "check"
  | "duplicate"
  | "blocked";

export type PreviewRow = AirbnbCsvRow & {
  status: PreviewStatus;
  note: string;
};

const DAY = 24 * 60 * 60 * 1000;

const sameAmount = (a: number, b: number) => Math.abs(a - b) < 0.005;

function classify(
  row: AirbnbCsvRow,
  existing: ExistingRevenue[],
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

  const sameCode = existing.filter((entry) =>
    (entry.reservation_reference ?? "").toUpperCase().includes(row.code)
  );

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
  existing: ExistingRevenue[],
  today: string
): PreviewRow[] {
  const seen = new Set<string>();

  return rows.map((row) => {
    const key = [row.code, row.payoutDate, row.amount].join("|");

    if (row.kind === "reservation" && !row.problem && seen.has(key)) {
      return { ...row, status: "duplicate", note: "Linha repetida no arquivo." };
    }

    seen.add(key);
    return { ...row, ...classify(row, existing, today) };
  });
}

export const isImportable = (status: PreviewStatus) =>
  status === "new" || status === "future" || status === "check";
