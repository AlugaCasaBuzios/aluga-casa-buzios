"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth/requireAdmin";
import {
  getAirbnbBlockedPeriods,
  type AirbnbBlockedPeriod,
} from "@/lib/availability/getAirbnbAvailability";
import { hasAirbnbCalendar } from "@/lib/availability/airbnbCalendars";
import {
  applyBlockEdit,
  buildBlockedDayMap,
  collapseDayMapToRanges,
  type BlockRange,
} from "@/lib/availability/manualBlockRanges";
import {
  getPriceCalendar,
  getTodayInBuzios,
  type PriceCalendar,
} from "@/lib/pricing/getPriceCalendar";
import { validatePricingCalendarEdit } from "@/lib/pricing/validatePricingCalendarEdit";
import { createSupabaseAdminClient } from "@/lib/supabaseAdmin";

/*
 * Todas as actions deste arquivo devolvem um resultado tipado (nunca
 * lançam pro cliente, nunca usam redirect) - são chamadas diretamente
 * pelo cliente via useTransition, não por <form action>, para não
 * recarregar a grade inteira a cada edição.
 */

function addDaysToDateOnly(date: string, days: number): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

function buildPricesPage(propertyId: string): string {
  return `/admin/precos/${encodeURIComponent(propertyId)}`;
}

async function loadAirbnbPeriods(
  propertyId: string
): Promise<AirbnbBlockedPeriod[]> {
  if (!hasAirbnbCalendar(propertyId)) {
    return [];
  }

  try {
    return await getAirbnbBlockedPeriods(propertyId, { fresh: true });
  } catch (error) {
    console.error(
      `Falha ao verificar o calendário do Airbnb de ${propertyId}:`,
      error
    );
    // Mais seguro deixar a edição seguir (nenhuma data é excluída por
    // esse motivo) do que travar a tela inteira por uma falha de rede.
    return [];
  }
}

export interface SaveCalendarEditsInput {
  propertyId: string;
  dates: string[];
  price?: number | null;
  minimumNights?: number | null;
  availability?: "disponivel" | "bloqueado";
  reason?: string | null;
  resetPrice?: boolean;
}

export type SaveCalendarEditsResult =
  | { ok: true; appliedCount: number; skippedAirbnbCount: number }
  | { ok: false; error: string };

/**
 * Salva preço/mínimo de noites e/ou disponibilidade para as datas
 * selecionadas. Datas ocupadas pelo Airbnb são ignoradas (não
 * rejeitam a ação inteira); datas passadas rejeitam tudo.
 */
export async function saveCalendarEdits(
  input: SaveCalendarEditsInput
): Promise<SaveCalendarEditsResult> {
  await requireAdmin();

  const propertyId = input.propertyId.trim();

  if (!propertyId) {
    return { ok: false, error: "Imóvel inválido." };
  }

  const airbnbPeriods = await loadAirbnbPeriods(propertyId);

  const validation = validatePricingCalendarEdit({
    dates: input.dates,
    today: getTodayInBuzios(),
    airbnbBlockedPeriods: airbnbPeriods,
    edit: {
      price: input.resetPrice ? null : input.price,
      minimumNights: input.resetPrice ? null : input.minimumNights,
    },
  });

  if (!validation.ok) {
    return { ok: false, error: validation.errors.join(" ") };
  }

  const { applicableDates, skippedAirbnbDates } = validation;

  if (applicableDates.length === 0) {
    return {
      ok: false,
      error: "Nenhuma data livre para editar nessa seleção.",
    };
  }

  const supabase = createSupabaseAdminClient();

  if (input.resetPrice) {
    const { error } = await supabase
      .from("date_pricing_overrides")
      .update({ active: false })
      .eq("property_id", propertyId)
      .in("pricing_date", applicableDates);

    if (error) {
      console.error("Erro ao voltar ao preço calculado:", error);
      return { ok: false, error: "Não foi possível voltar ao preço calculado." };
    }
  } else if (
    input.price !== undefined ||
    input.minimumNights !== undefined
  ) {
    const rows = applicableDates
      .map((date) => ({
        property_id: propertyId,
        pricing_date: date,
        manual_price: input.price ?? null,
        minimum_nights: input.minimumNights ?? null,
        active: true,
      }))
      // A tabela exige pelo menos um dos dois preenchido.
      .filter(
        (row) =>
          row.manual_price !== null || row.minimum_nights !== null
      );

    if (rows.length > 0) {
      const { error } = await supabase
        .from("date_pricing_overrides")
        .upsert(rows, { onConflict: "property_id,pricing_date" });

      if (error) {
        console.error("Erro ao salvar preço por data:", error);
        return { ok: false, error: "Não foi possível salvar o preço." };
      }
    }
  }

  if (input.availability) {
    const sortedDates = [...applicableDates].sort();
    const minDate = sortedDates[0]!;
    const maxDate = sortedDates[sortedDates.length - 1]!;

    // Janela um pouco maior que a seleção, pra enxergar bloqueios
    // vizinhos (candidatos a fusão) que terminam/começam exatamente
    // na borda da seleção.
    const windowStart = addDaysToDateOnly(minDate, -1);
    const windowEnd = addDaysToDateOnly(maxDate, 2);

    const { data: existingBlocksRaw, error: fetchError } = await supabase
      .from("manual_availability_blocks")
      .select("id, start_date, end_date_exclusive, reason")
      .eq("property_id", propertyId)
      .eq("active", true)
      .lt("start_date", windowEnd)
      .gt("end_date_exclusive", windowStart);

    if (fetchError) {
      console.error(
        "Erro ao consultar bloqueios manuais existentes:",
        fetchError
      );
      return {
        ok: false,
        error: "Não foi possível consultar os bloqueios atuais.",
      };
    }

    const existingRows = existingBlocksRaw ?? [];

    const existingRanges: BlockRange[] = existingRows.map((row) => ({
      startDate: String(row.start_date),
      endDateExclusive: String(row.end_date_exclusive),
      reason:
        row.reason === null || row.reason === undefined
          ? null
          : String(row.reason),
    }));

    const dayMap = buildBlockedDayMap(existingRanges);

    const editedDayMap = applyBlockEdit(
      dayMap,
      applicableDates,
      input.availability === "bloqueado"
        ? { type: "block", reason: input.reason ?? null }
        : { type: "unblock" }
    );

    const newRanges = collapseDayMapToRanges(editedDayMap);

    const existingIds = existingRows.map((row) => String(row.id));

    if (existingIds.length > 0) {
      const { error: deactivateError } = await supabase
        .from("manual_availability_blocks")
        .update({ active: false })
        .in("id", existingIds);

      if (deactivateError) {
        console.error(
          "Erro ao desativar bloqueios antigos:",
          deactivateError
        );
        return {
          ok: false,
          error: "Não foi possível atualizar o bloqueio.",
        };
      }
    }

    if (newRanges.length > 0) {
      const { error: insertError } = await supabase
        .from("manual_availability_blocks")
        .insert(
          newRanges.map((range) => ({
            property_id: propertyId,
            start_date: range.startDate,
            end_date_exclusive: range.endDateExclusive,
            reason: range.reason,
            active: true,
          }))
        );

      if (insertError) {
        console.error("Erro ao gravar novo bloqueio:", insertError);
        return {
          ok: false,
          error: "Não foi possível gravar o novo bloqueio.",
        };
      }
    }
  }

  revalidatePath(buildPricesPage(propertyId));

  return {
    ok: true,
    appliedCount: applicableDates.length,
    skippedAirbnbCount: skippedAirbnbDates.length,
  };
}

export interface SaveHouseSettingsInput {
  propertyId: string;
  basePrice: number;
  weekendPrice: number | null;
  defaultMinimumNights: number | null;
  siteDiscountPercent: number;
}

export type SaveHouseSettingsResult =
  | { ok: true }
  | { ok: false; error: string };

export async function saveHouseSettings(
  input: SaveHouseSettingsInput
): Promise<SaveHouseSettingsResult> {
  await requireAdmin();

  const propertyId = input.propertyId.trim();

  if (!propertyId) {
    return { ok: false, error: "Imóvel inválido." };
  }

  if (!Number.isFinite(input.basePrice) || input.basePrice <= 0) {
    return { ok: false, error: "O preço-base precisa ser maior que zero." };
  }

  if (
    input.weekendPrice !== null &&
    (!Number.isFinite(input.weekendPrice) || input.weekendPrice <= 0)
  ) {
    return {
      ok: false,
      error: "O preço de fim de semana precisa ser maior que zero.",
    };
  }

  if (
    input.defaultMinimumNights !== null &&
    (!Number.isInteger(input.defaultMinimumNights) ||
      input.defaultMinimumNights < 1)
  ) {
    return {
      ok: false,
      error: "A estadia mínima padrão precisa ser um número inteiro maior ou igual a 1.",
    };
  }

  if (
    !Number.isFinite(input.siteDiscountPercent) ||
    input.siteDiscountPercent < 0 ||
    input.siteDiscountPercent > 50
  ) {
    return {
      ok: false,
      error: "O desconto do site precisa estar entre 0% e 50%.",
    };
  }

  const supabase = createSupabaseAdminClient();

  const { error } = await supabase
    .from("property_pricing")
    .update({
      base_price: input.basePrice,
      weekend_price: input.weekendPrice,
      minimum_nights: input.defaultMinimumNights,
      site_discount_percent: input.siteDiscountPercent,
    })
    .eq("property_id", propertyId);

  if (error) {
    console.error("Erro ao salvar configurações da casa:", error);
    return { ok: false, error: "Não foi possível salvar as configurações." };
  }

  revalidatePath(buildPricesPage(propertyId));

  return { ok: true };
}

export interface PropertySpecialRuleInput {
  propertyId: string;
  id?: string;
  name: string;
  startDate: string;
  endDate: string;
  priceMode: "multiplier" | "fixed";
  multiplier?: number;
  nightlyPrice?: number;
  minimumNights: number;
  priority: number;
  label: string;
}

export type SavePropertySpecialRuleResult =
  | { ok: true }
  | { ok: false; error: string };

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isValidDateOnly(value: string): boolean {
  if (!DATE_ONLY_PATTERN.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

/**
 * Cria ou edita uma regra especial exclusiva deste imóvel.
 * `property_id` é sempre fixado no imóvel da página - nunca null
 * (regra global) - e as consultas sempre filtram por ele, pra nunca
 * alterar por acidente uma regra que vale para todos os imóveis.
 */
export async function savePropertySpecialRule(
  input: PropertySpecialRuleInput
): Promise<SavePropertySpecialRuleResult> {
  await requireAdmin();

  const propertyId = input.propertyId.trim();
  const name = input.name.trim();
  const label = input.label.trim();

  if (!propertyId) {
    return { ok: false, error: "Imóvel inválido." };
  }

  if (!name) {
    return { ok: false, error: "Informe um nome para o período." };
  }

  if (!label) {
    return { ok: false, error: "Informe uma categoria para o período." };
  }

  if (
    !isValidDateOnly(input.startDate) ||
    !isValidDateOnly(input.endDate) ||
    input.startDate > input.endDate
  ) {
    return {
      ok: false,
      error: "Datas inválidas: o início precisa ser igual ou anterior ao fim.",
    };
  }

  if (
    !Number.isInteger(input.minimumNights) ||
    input.minimumNights < 1
  ) {
    return {
      ok: false,
      error: "A estadia mínima precisa ser um número inteiro maior ou igual a 1.",
    };
  }

  let multiplier = 1;
  let nightlyPrice: number | null = null;

  if (input.priceMode === "fixed") {
    if (!Number.isFinite(input.nightlyPrice) || (input.nightlyPrice ?? 0) <= 0) {
      return { ok: false, error: "O preço fixo precisa ser maior que zero." };
    }
    nightlyPrice = input.nightlyPrice!;
  } else {
    if (!Number.isFinite(input.multiplier) || (input.multiplier ?? 0) <= 0) {
      return { ok: false, error: "O multiplicador precisa ser maior que zero." };
    }
    multiplier = input.multiplier!;
  }

  const supabase = createSupabaseAdminClient();

  const row = {
    name,
    start_date: input.startDate,
    end_date: input.endDate,
    multiplier,
    nightly_price: nightlyPrice,
    property_id: propertyId,
    minimum_nights: input.minimumNights,
    priority: input.priority,
    label,
    active: true,
  };

  const { error } = input.id
    ? await supabase
        .from("special_pricing_rules")
        .update(row)
        // Trava de segurança: só edita se a regra já for deste imóvel.
        .eq("id", input.id)
        .eq("property_id", propertyId)
    : await supabase
        .from("special_pricing_rules")
        .insert({ id: randomUUID(), ...row });

  if (error) {
    console.error("Erro ao salvar período especial do imóvel:", error);
    return { ok: false, error: "Não foi possível salvar o período especial." };
  }

  revalidatePath(buildPricesPage(propertyId));

  return { ok: true };
}

export async function deletePropertySpecialRule(
  propertyId: string,
  ruleId: string
): Promise<SavePropertySpecialRuleResult> {
  await requireAdmin();

  const trimmedPropertyId = propertyId.trim();

  if (!trimmedPropertyId || !ruleId) {
    return { ok: false, error: "Dados inválidos." };
  }

  const supabase = createSupabaseAdminClient();

  const { error } = await supabase
    .from("special_pricing_rules")
    .delete()
    .eq("id", ruleId)
    // Mesma trava: só exclui se a regra for deste imóvel.
    .eq("property_id", trimmedPropertyId);

  if (error) {
    console.error("Erro ao excluir período especial do imóvel:", error);
    return { ok: false, error: "Não foi possível excluir o período especial." };
  }

  revalidatePath(buildPricesPage(trimmedPropertyId));

  return { ok: true };
}

/**
 * Carrega (ou recarrega) uma janela do calendário de preços - usado
 * tanto para "carregar mais meses" ao rolar quanto para atualizar a
 * grade depois de salvar uma edição, sem recarregar a página.
 */
export async function getCalendarWindow(
  propertyId: string,
  startDate: string,
  days: number
): Promise<PriceCalendar | null> {
  await requireAdmin();
  return getPriceCalendar(propertyId, startDate, days);
}
