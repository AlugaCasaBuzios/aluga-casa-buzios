"use client";

import { useState, useTransition } from "react";

import type {
  ImportResult,
  PreviewResult,
} from "@/app/admin/relatorios/importar-airbnb/actions";
import {
  isImportable,
  type PreviewRow,
  type PreviewStatus,
} from "@/lib/airbnbImport/buildPreview";
import { parseAirbnbAmount } from "@/lib/airbnbImport/parseAirbnbCsv";

type Props = {
  properties: { id: string; title: string }[];
  previewAction: (csvText: string) => Promise<PreviewResult>;
  confirmAction: (input: {
    csvText: string;
    lines: number[];
    links: Record<string, string>;
    cleaning: Record<number, number>;
  }) => Promise<ImportResult>;
};

const STATUS: Record<PreviewStatus, { label: string; className: string }> = {
  new: { label: "Nova", className: "bg-emerald-100 text-emerald-900" },
  future: { label: "Prevista", className: "bg-sky-100 text-sky-900" },
  check: { label: "Conferir", className: "bg-amber-100 text-amber-900" },
  cleaning: { label: "Falta a faxina", className: "bg-amber-100 text-amber-900" },
  duplicate: { label: "Já lançada", className: "bg-slate-200 text-slate-700" },
  blocked: { label: "Não importa", className: "bg-slate-200 text-slate-700" },
};

const money = (value: number | null) =>
  value === null
    ? "—"
    : value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// Aceita 350 / 350,00 / 1.350,00. Vazio vale zero; inválido vale null.
const parseCleaning = (value: string): number | null =>
  value.trim() === "" ? 0 : parseAirbnbAmount(value);

const day = (value: string | null) =>
  value ? value.split("-").reverse().join("/") : "—";

export default function AirbnbCsvImporter({
  properties,
  previewAction,
  confirmAction,
}: Props) {
  const [csvText, setCsvText] = useState("");
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [cleaning, setCleaning] = useState<Record<number, string>>({});
  const [cleaningForAll, setCleaningForAll] = useState("");
  const [dateWarning, setDateWarning] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pending, startTransition] = useTransition();

  function handleFile(file: File | undefined) {
    if (!file) return;
    setRows([]);
    setError("");
    setSuccess("");

    startTransition(async () => {
      try {
        const text = await file.text();
        const result = await previewAction(text);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setCsvText(text);
        setRows(result.rows);
        setLinks(result.links);
        setCleaning(
          Object.fromEntries(
            result.rows.map((row) => [
              row.line,
              row.cleaningSuggested.toFixed(2).replace(".", ","),
            ])
          )
        );
        setDateWarning(result.dateFormatAssumed);
        setSelected(
          new Set(
            result.rows
              .filter((row) => row.status === "new")
              .map((row) => row.line)
          )
        );
      } catch {
        setError("Não foi possível ler o arquivo. Tente novamente.");
      }
    });
  }

  const chosen = rows.filter((row) => selected.has(row.line));
  const listings = Array.from(
    new Set(
      rows
        .filter((row) => isImportable(row.status) && row.status !== "cleaning")
        .map((row) => row.listing)
    )
  );
  const missingLink = chosen.some(
    (row) => row.status !== "cleaning" && !links[row.listing]
  );
  const revenueRows = chosen.filter((row) => row.status !== "cleaning");
  const invalidCleaning = chosen.some((row) => {
    const value = parseCleaning(cleaning[row.line] ?? "");
    return value === null || value < 0 || value > (row.amount ?? 0);
  });
  const cleaningTotal = chosen.reduce(
    (sum, row) => sum + (parseCleaning(cleaning[row.line] ?? "") ?? 0),
    0
  );
  const total = revenueRows.reduce((sum, row) => sum + (row.amount ?? 0), 0);

  function toggle(line: number) {
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(line)) next.add(line);
      return next;
    });
  }

  function handleConfirm() {
    setError("");
    startTransition(async () => {
      try {
        const result = await confirmAction({
          csvText,
          lines: chosen.map((row) => row.line),
          links,
          cleaning: Object.fromEntries(
            chosen.map((row) => [
              row.line,
              parseCleaning(cleaning[row.line] ?? "") ?? 0,
            ])
          ),
        });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setRows([]);
        setSuccess(
          `${result.imported} reserva(s) e ${result.cleanings} faxina(s) lançada(s).` +
            (result.skipped > 0
              ? ` ${result.skipped} ignorada(s) por já existir(em).`
              : "") +
            (result.linksSaved
              ? ""
              : " A ligação entre anúncio e imóvel não foi memorizada.")
        );
      } catch {
        setError(
          "A conexão falhou. Escolha o arquivo de novo para ver o que já foi lançado."
        );
      }
    });
  }

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-white p-5 shadow-sm sm:p-6">
        <label className="grid gap-2 font-semibold text-slate-700">
          Arquivo CSV do Airbnb
          <input
            type="file"
            accept=".csv,text/csv"
            disabled={pending}
            onChange={(event) => {
              handleFile(event.target.files?.[0]);
              event.target.value = "";
            }}
            className="min-h-12 rounded-xl border border-slate-300 p-3"
          />
        </label>
        {pending && <p role="status" className="mt-3 text-slate-600">Processando...</p>}
        {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-4 font-semibold text-red-800">{error}</p>}
        {success && <p role="status" className="mt-3 rounded-xl bg-emerald-50 p-4 font-semibold text-emerald-800">{success}</p>}
      </section>

      {rows.length > 0 && (
        <>
          {dateWarning && (
            <p className="rounded-2xl bg-amber-50 p-4 font-semibold text-amber-900">
              Confira as datas: neste arquivo não foi possível confirmar se o mês vem antes do dia.
            </p>
          )}

          {listings.length > 0 && (
            <section className="rounded-3xl bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-xl font-bold text-slate-900">1. Qual imóvel é cada anúncio?</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {listings.map((listing) => (
                  <label key={listing} className="grid content-between gap-2 text-sm font-semibold text-slate-700">
                    {listing}
                    <select
                      value={links[listing] ?? ""}
                      onChange={(event) =>
                        setLinks({ ...links, [listing]: event.target.value })
                      }
                      className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4"
                    >
                      <option value="">Escolha o imóvel</option>
                      {properties.map((property) => (
                        <option key={property.id} value={property.id}>{property.title}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </section>
          )}

          <section className="rounded-3xl bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-xl font-bold text-slate-900">2. Confira as reservas</h2>
            <p className="mt-1 text-sm text-slate-600">
              O valor lançado é o líquido, já sem a taxa do Airbnb, na data do pagamento. A faxina entra como despesa e sai da base antes da sua comissão. Corrija o valor se pagou diferente, ou deixe 0 para não lançar.
            </p>
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <label className="grid gap-2 text-sm font-semibold text-slate-700">
                Mesma faxina para todas (R$)
                <input
                  inputMode="decimal"
                  placeholder="Ex.: 250"
                  value={cleaningForAll}
                  onChange={(event) => setCleaningForAll(event.target.value)}
                  className="min-h-12 w-48 rounded-xl border border-slate-300 px-4"
                />
              </label>
              <button
                type="button"
                disabled={
                  pending ||
                  cleaningForAll.trim() === "" ||
                  parseCleaning(cleaningForAll) === null
                }
                onClick={() =>
                  setCleaning(
                    Object.fromEntries(
                      rows.map((row) => [
                        row.line,
                        row.cleaningExists ? "0" : cleaningForAll,
                      ])
                    )
                  )
                }
                className="min-h-12 rounded-xl bg-blue-950 px-5 font-bold text-white disabled:bg-slate-300 disabled:text-slate-600"
              >
                Aplicar a todas
              </button>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="text-slate-500">
                  <tr>
                    {["Lançar", "Pagamento", "Reserva", "Anúncio", "Bruto", "Taxa Airbnb", "Líquido", "Faxina", "Base da comissão", "Situação"].map((title) => (
                      <th key={title} className="px-3 py-2">{title}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((row) => (
                    <tr key={row.line} className={isImportable(row.status) ? "" : "text-slate-500"}>
                      <td className="px-3 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Lançar reserva ${row.code}`}
                          className="h-5 w-5"
                          checked={selected.has(row.line)}
                          disabled={!isImportable(row.status) || pending}
                          onChange={() => toggle(row.line)}
                        />
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">{day(row.payoutDate)}</td>
                      <td className="px-3 py-3">
                        <strong className="block">{row.guest || row.type}</strong>
                        <span className="whitespace-nowrap text-xs">{row.code} · {day(row.startDate)} a {day(row.endDate)}</span>
                      </td>
                      <td className="px-3 py-3">{row.listing}</td>
                      <td className="whitespace-nowrap px-3 py-3">{money(row.grossAmount)}</td>
                      <td className="whitespace-nowrap px-3 py-3">{money(row.serviceFee)}</td>
                      <td className="whitespace-nowrap px-3 py-3 font-bold">{money(row.amount)}</td>
                      <td className="px-3 py-3">
                        {isImportable(row.status) && !row.cleaningExists ? (
                          <input
                            inputMode="decimal"
                            aria-label={`Faxina da reserva ${row.code}`}
                            value={cleaning[row.line] ?? ""}
                            disabled={pending}
                            onChange={(event) =>
                              setCleaning({ ...cleaning, [row.line]: event.target.value })
                            }
                            className="min-h-11 w-24 rounded-xl border border-slate-300 px-3"
                          />
                        ) : row.cleaningExists ? "Já lançada" : "—"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 font-bold">
                        {isImportable(row.status) && !row.cleaningExists
                          ? money(
                              (row.amount ?? 0) -
                                (parseCleaning(cleaning[row.line] ?? "") ?? 0)
                            )
                          : "—"}
                      </td>
                      <td className="min-w-52 px-3 py-3">
                        <span className={`rounded-full px-3 py-1 text-xs font-bold ${STATUS[row.status].className}`}>
                          {STATUS[row.status].label}
                        </span>
                        <span className="mt-1 block text-xs">{row.note}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <button
              type="button"
              onClick={handleConfirm}
              disabled={pending || chosen.length === 0 || missingLink || invalidCleaning}
              className="mt-5 min-h-12 w-full rounded-xl bg-emerald-700 px-5 py-3 font-bold text-white transition hover:bg-emerald-800 disabled:bg-slate-300 disabled:text-slate-600"
            >
              {chosen.length === 0
                ? "Marque as reservas que deseja lançar"
                : missingLink
                  ? "Escolha o imóvel de cada anúncio marcado"
                  : invalidCleaning
                    ? "Revise o valor da faxina"
                    : `Lançar ${revenueRows.length} reserva(s) ${money(total)} e faxinas ${money(cleaningTotal)}`}
            </button>
          </section>
        </>
      )}
    </div>
  );
}
