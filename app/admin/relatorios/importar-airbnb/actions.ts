"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  buildPreview,
  isImportable,
  type ExistingEntry,
  type PreviewRow,
} from "@/lib/airbnbImport/buildPreview";
import {
  buildReservationDescription,
  parseAirbnbCsv,
  type AirbnbCsvRow,
} from "@/lib/airbnbImport/parseAirbnbCsv";
import { createSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { createSupabaseServerClient } from "@/lib/supabaseServer";

const MAX_CSV_LENGTH = 700_000;
const PAGE_SIZE = 1000;

type AdminClient = ReturnType<typeof createSupabaseAdminClient>;

export type PreviewResult =
  | {
      ok: true;
      rows: PreviewRow[];
      links: Record<string, string>;
      dateFormatAssumed: boolean;
    }
  | { ok: false; error: string };

export type ImportResult =
  | {
      ok: true;
      imported: number;
      cleanings: number;
      skipped: number;
      linksSaved: boolean;
    }
  | { ok: false; error: string };

async function requireAdmin() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/admin/login");

  const { data: profile, error } = await supabase
    .from("management_users")
    .select("role, active")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !profile?.active || profile.role !== "admin") {
    redirect("/equipe/manutencao");
  }

  return { user, adminSupabase: createSupabaseAdminClient() };
}

function getToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

async function loadExistingEntries(
  adminSupabase: AdminClient
): Promise<ExistingEntry[]> {
  const result: ExistingEntry[] = [];

  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await adminSupabase
      .from("property_financial_entries")
      .select(
        "property_id, entry_type, category, entry_date, amount, reservation_reference"
      )
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) throw error;

    result.push(...((data ?? []) as ExistingEntry[]));
    if ((data ?? []).length < PAGE_SIZE) return result;
  }
}

async function analyze(
  adminSupabase: AdminClient,
  csvText: unknown
): Promise<
  | { ok: true; rows: PreviewRow[]; dateFormatAssumed: boolean }
  | { ok: false; error: string }
> {
  if (typeof csvText !== "string" || !csvText.trim()) {
    return { ok: false, error: "O arquivo está vazio." };
  }

  if (csvText.length > MAX_CSV_LENGTH) {
    return { ok: false, error: "Arquivo muito grande. Baixe um período menor." };
  }

  const parsed = parseAirbnbCsv(csvText);
  if (!parsed.ok) return parsed;

  try {
    const existing = await loadExistingEntries(adminSupabase);
    return {
      ok: true,
      rows: buildPreview(parsed.rows, existing, getToday()),
      dateFormatAssumed: parsed.dateFormatAssumed,
    };
  } catch (error) {
    // Sem os lançamentos atuais não há como evitar duplicidade.
    console.error("Erro ao carregar lançamentos para importação:", error);
    return {
      ok: false,
      error: "Não foi possível conferir os lançamentos existentes. Tente novamente.",
    };
  }
}

export async function previewAirbnbImport(
  csvText: string
): Promise<PreviewResult> {
  const { adminSupabase } = await requireAdmin();
  const analysis = await analyze(adminSupabase, csvText);
  if (!analysis.ok) return analysis;

  const { data, error } = await adminSupabase
    .from("airbnb_listing_links")
    .select("listing_name, property_id");

  if (error) {
    console.error("Erro ao carregar vínculos de anúncios:", error);
  }

  return {
    ...analysis,
    links: Object.fromEntries(
      (data ?? []).map((link) => [link.listing_name, link.property_id])
    ),
  };
}

export async function confirmAirbnbImport(input: {
  csvText: string;
  lines: number[];
  links: Record<string, string>;
  /** Valor da faxina por linha do arquivo. Zero = não lançar. */
  cleaning: Record<number, number>;
}): Promise<ImportResult> {
  const { user, adminSupabase } = await requireAdmin();

  if (!Array.isArray(input?.lines) || !input.links || !input.cleaning) {
    return { ok: false, error: "Selecione ao menos uma reserva." };
  }

  // Tudo é conferido de novo no servidor, inclusive duplicidade.
  const analysis = await analyze(adminSupabase, input.csvText);
  if (!analysis.ok) return analysis;

  const requested = new Set(input.lines);
  const selected = analysis.rows.filter(
    (row) => requested.has(row.line) && isImportable(row.status)
  );

  if (selected.length === 0) {
    return { ok: false, error: "Nenhuma reserva nova para lançar." };
  }

  const { data: properties, error: propertiesError } = await adminSupabase
    .from("property_catalog")
    .select("id");

  if (propertiesError) {
    console.error("Erro ao carregar imóveis:", propertiesError);
    return { ok: false, error: "Não foi possível carregar os imóveis." };
  }

  const propertyIds = new Set((properties ?? []).map((item) => item.id));
  const usedLinks = new Map<string, string>();

  for (const row of selected) {
    if (row.status === "cleaning") continue;

    const propertyId = input.links[row.listing];
    if (!propertyId || !propertyIds.has(propertyId)) {
      return { ok: false, error: `Escolha o imóvel do anúncio "${row.listing}".` };
    }
    usedLinks.set(row.listing, propertyId);
  }

  const toEntry = (row: AirbnbCsvRow) => ({
    property_id: usedLinks.get(row.listing),
    entry_date: row.payoutDate,
    entry_type: "revenue",
    category: "Reserva",
    channel: "Airbnb",
    description: buildReservationDescription(row),
    amount: row.amount,
    deduct_from_owner: false,
    reservation_reference: row.code,
    entry_source: "manual",
    receipt_status: "not_required",
    created_by: user.id,
  });

  const cleaningEntries: Record<string, unknown>[] = [];
  const cleaningCodes = new Set<string>();

  for (const row of selected) {
    // Uma faxina por reserva, mesmo que ela seja paga em parcelas.
    if (row.cleaningExists || cleaningCodes.has(row.code)) continue;

    const value = input.cleaning[row.line] ?? 0;

    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < 0 ||
      value > (row.amount ?? 0)
    ) {
      return { ok: false, error: `Revise o valor da faxina da reserva ${row.code}.` };
    }

    if (value === 0) continue;

    cleaningCodes.add(row.code);
    cleaningEntries.push({
      property_id: row.revenueEntry?.propertyId ?? usedLinks.get(row.listing),
      entry_date: row.revenueEntry?.entryDate ?? row.payoutDate,
      entry_type: "expense",
      category: "Faxina",
      channel: null,
      description: buildReservationDescription(row).replace(/^Reserva/, "Faxina"),
      amount: Math.round(value * 100) / 100,
      deduct_from_owner: false,
      reservation_reference: row.code,
      entry_source: "manual",
      receipt_status: "pending",
      created_by: user.id,
    });
  }

  const revenueEntries = selected
    .filter((row) => row.status !== "cleaning")
    .map(toEntry);

  if (revenueEntries.length + cleaningEntries.length === 0) {
    return { ok: false, error: "Nenhuma reserva ou faxina para lançar." };
  }

  // Um único insert: ou entram todas, ou nenhuma.
  const { error: insertError } = await adminSupabase
    .from("property_financial_entries")
    .insert([...revenueEntries, ...cleaningEntries]);

  if (insertError) {
    console.error("Erro ao importar reservas do Airbnb:", insertError);
    return { ok: false, error: "Não foi possível lançar as reservas. Nada foi gravado." };
  }

  const { error: linksError } = usedLinks.size === 0
    ? { error: null }
    : await adminSupabase
    .from("airbnb_listing_links")
    .upsert(
      Array.from(usedLinks, ([listing_name, property_id]) => ({
        listing_name,
        property_id,
        updated_at: new Date().toISOString(),
      })),
      { onConflict: "listing_name" }
    );

  if (linksError) {
    console.error("Erro ao salvar vínculos de anúncios:", linksError);
  }

  revalidatePath("/admin/relatorios");

  return {
    ok: true,
    imported: revenueEntries.length,
    cleanings: cleaningEntries.length,
    skipped: requested.size - selected.length,
    linksSaved: !linksError,
  };
}
