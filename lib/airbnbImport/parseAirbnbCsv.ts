/*
 * Leitura do CSV de ganhos do Airbnb (Ganhos > Próximos ou Pagos).
 * O arquivo mistura formatos: datas em mês/dia/ano e valores ora
 * como 12718.72, ora como 2.832,28.
 */

export type AirbnbCsvRow = {
  line: number;
  kind: "reservation" | "other";
  type: string;
  code: string;
  payoutDate: string | null;
  startDate: string | null;
  endDate: string | null;
  guest: string;
  listing: string;
  currency: string;
  amount: number | null;
  serviceFee: number | null;
  cleaningFee: number | null;
  grossAmount: number | null;
  problem: string | null;
};

export type AirbnbCsvResult =
  | { ok: true; rows: AirbnbCsvRow[]; dateFormatAssumed: boolean }
  | { ok: false; error: string };

const REQUIRED_HEADERS = [
  "Data",
  "Tipo",
  "Código de confirmação",
  "Anúncio",
  "Moeda",
  "Valor",
];

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];

    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

export function parseAirbnbAmount(value: string): number | null {
  const clean = value.replace(/\s|R\$/g, "");
  let normalized: string;

  if (/^-?\d+([.,]\d{1,2})?$/.test(clean)) {
    normalized = clean.replace(",", ".");
  } else if (/^-?\d{1,3}(\.\d{3})+,\d{1,2}$/.test(clean)) {
    normalized = clean.replace(/\./g, "").replace(",", ".");
  } else if (/^-?\d{1,3}(,\d{3})+\.\d{1,2}$/.test(clean)) {
    normalized = clean.replace(/,/g, "");
  } else {
    // Ex.: "1.234" é ambíguo. Melhor avisar do que lançar errado.
    return null;
  }

  return Math.round(Number(normalized) * 100) / 100;
}

type DateOrder = "mdy" | "dmy";

function toIsoDate(value: string, order: DateOrder): string | null {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  if (!match) return null;

  const first = Number(match[1]);
  const second = Number(match[2]);
  const year = Number(match[3]);
  const month = order === "mdy" ? first : second;
  const day = order === "mdy" ? second : first;
  const date = new Date(Date.UTC(year, month - 1, day));

  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }

  return date.toISOString().slice(0, 10);
}

export function parseAirbnbCsv(text: string): AirbnbCsvResult {
  const table = parseCsv(text.replace(/^\uFEFF/, ""));
  const headers = (table[0] ?? []).map((header) => header.trim());
  const missing = REQUIRED_HEADERS.filter((name) => !headers.includes(name));

  if (missing.length > 0) {
    return {
      ok: false,
      error: `Este arquivo não parece ser o CSV de ganhos do Airbnb em português. Faltam as colunas: ${missing.join(", ")}.`,
    };
  }

  const records = table
    .slice(1)
    .map((cells, index) => ({ cells, line: index + 2 }))
    .filter(({ cells }) => cells.some((cell) => cell.trim() !== ""));

  const read = (cells: string[], name: string) => {
    const index = headers.indexOf(name);
    return index === -1 ? "" : (cells[index] ?? "").trim();
  };

  let monthFirst = false;
  let dayFirst = false;

  for (const { cells } of records) {
    for (const name of ["Data", "Data da reserva", "Data de início", "Data de término"]) {
      const match = /^(\d{1,2})\/(\d{1,2})\/\d{4}$/.exec(read(cells, name));
      if (match && Number(match[1]) > 12) dayFirst = true;
      if (match && Number(match[2]) > 12) monthFirst = true;
    }
  }

  if (monthFirst && dayFirst) {
    return {
      ok: false,
      error: "As datas do arquivo estão em formatos misturados. Baixe o CSV de novo no Airbnb, sem editar no Excel.",
    };
  }

  const order: DateOrder = dayFirst ? "dmy" : "mdy";

  const rows = records.map(({ cells, line }): AirbnbCsvRow => {
    const type = read(cells, "Tipo");
    const row: AirbnbCsvRow = {
      line,
      kind: type.toLowerCase() === "reserva" ? "reservation" : "other",
      type,
      code: read(cells, "Código de confirmação").toUpperCase(),
      payoutDate: toIsoDate(read(cells, "Data"), order),
      startDate: toIsoDate(read(cells, "Data de início"), order),
      endDate: toIsoDate(read(cells, "Data de término"), order),
      guest: read(cells, "Hóspede"),
      listing: read(cells, "Anúncio"),
      currency: read(cells, "Moeda"),
      amount: parseAirbnbAmount(read(cells, "Valor")),
      serviceFee: parseAirbnbAmount(read(cells, "Taxa de serviço")),
      cleaningFee: parseAirbnbAmount(read(cells, "Taxa de limpeza")),
      grossAmount: parseAirbnbAmount(read(cells, "Ganhos brutos")),
      problem: null,
    };

    if (row.kind === "reservation") {
      if (!row.code) row.problem = "Sem código de confirmação.";
      else if (!row.listing) row.problem = "Sem nome do anúncio.";
      else if (!row.payoutDate) row.problem = "Data não reconhecida.";
      else if (row.currency !== "BRL") row.problem = "Valor não está em reais.";
      else if (row.amount === null) row.problem = "Valor não reconhecido.";
      else if (row.amount <= 0) row.problem = "Valor zerado ou negativo.";
    }

    return row;
  });

  return { ok: true, rows, dateFormatAssumed: !monthFirst && !dayFirst };
}

export function buildReservationDescription(row: AirbnbCsvRow): string {
  const short = (value: string) => `${value.slice(8, 10)}/${value.slice(5, 7)}`;
  const name = row.guest.split(/\s+/)[0] || row.code;

  if (!row.startDate || !row.endDate) return `Reserva ${name}`;

  return `Reserva ${name} — ${short(row.startDate)} a ${short(row.endDate)}/${row.endDate.slice(0, 4)}`;
}
