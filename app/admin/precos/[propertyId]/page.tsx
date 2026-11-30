import Link from "next/link";
import { notFound } from "next/navigation";

import CopyLinkButton from "@/components/admin/CopyLinkButton";
import HouseSettingsPanel, {
  type GlobalSpecialRuleRow,
  type PropertySpecialRuleRow,
} from "@/components/admin/pricing-calendar/HouseSettingsPanel";
import PricingCalendarApp from "@/components/admin/pricing-calendar/PricingCalendarApp";
import { requireAdmin } from "@/lib/auth/requireAdmin";
import {
  buildIcalExportPath,
  ensureIcalExport,
} from "@/lib/availability/icalExport";
import {
  getPriceCalendar,
  getTodayInBuzios,
} from "@/lib/pricing/getPriceCalendar";
import { createSupabaseAdminClient } from "@/lib/supabaseAdmin";

import { confirmPricingReviewed, regenerateIcalLink } from "../actions";

export const dynamic = "force-dynamic";

// ~13 meses pra frente - "carregar mais meses" estende além disso.
const CALENDAR_DAYS = 395;

type PropertyPricesPageProps = {
  params: Promise<{
    propertyId: string;
  }>;

  searchParams: Promise<{
    revisado?: string;
    ical?: string;
    erro?: string;
  }>;
};

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  });
}

export default async function PropertyPricesPage({
  params,
  searchParams,
}: PropertyPricesPageProps) {
  const { propertyId } = await params;
  const { revisado, ical, erro } = await searchParams;

  await requireAdmin();

  const supabase = createSupabaseAdminClient();

  const { data: pricing } = await supabase
    .from("property_pricing")
    .select(
      "property_id, property_name, pricing_reviewed_at, base_price, weekend_price, minimum_nights, site_discount_percent"
    )
    .eq("property_id", propertyId)
    .maybeSingle();

  if (!pricing) {
    notFound();
  }

  const todayInBuzios = getTodayInBuzios();

  const [calendar, icalExport, specialRulesResult] = await Promise.all([
    getPriceCalendar(propertyId, todayInBuzios, CALENDAR_DAYS),
    ensureIcalExport(propertyId),
    supabase
      .from("special_pricing_rules")
      .select(
        "id, name, start_date, end_date, multiplier, nightly_price, property_id, minimum_nights, priority, label, active"
      )
      .or(`property_id.eq.${propertyId},property_id.is.null`)
      .eq("active", true)
      .order("start_date", { ascending: true }),
  ]);

  const icalPath = icalExport
    ? buildIcalExportPath(propertyId, icalExport.token)
    : null;

  const propertyRules: PropertySpecialRuleRow[] = (
    specialRulesResult.data ?? []
  )
    .filter((row) => row.property_id === propertyId)
    .map((row) => ({
      id: String(row.id),
      name: String(row.name),
      startDate: String(row.start_date),
      endDate: String(row.end_date),
      multiplier: Number(row.multiplier),
      nightlyPrice:
        row.nightly_price === null ? null : Number(row.nightly_price),
      minimumNights: Number(row.minimum_nights),
      priority: Number(row.priority),
      label: String(row.label),
    }));

  const globalRules: GlobalSpecialRuleRow[] = (
    specialRulesResult.data ?? []
  )
    .filter((row) => row.property_id === null)
    .map((row) => ({
      id: String(row.id),
      name: String(row.name),
      startDate: String(row.start_date),
      endDate: String(row.end_date),
    }));

  const defaultMinimumNights = pricing.minimum_nights
    ? Number(pricing.minimum_nights)
    : 1;

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-10 pb-32 lg:pb-10">
      <div className="mx-auto max-w-7xl">
        <Link
          href="/admin/precos"
          className="mb-6 inline-flex font-semibold text-blue-950 hover:underline"
        >
          ← Voltar para a revisão de preços
        </Link>

        <header className="mb-8 rounded-3xl bg-blue-950 p-8 text-white shadow-lg">
          <p className="text-sm font-semibold uppercase tracking-widest text-blue-200">
            Preços e calendário
          </p>

          <h1 className="mt-2 text-3xl font-bold">{pricing.property_name}</h1>

          <p className="mt-2 text-blue-100">
            Clique num dia para editar, ou clique e arraste para selecionar um
            período.
          </p>
        </header>

        {revisado === "1" && (
          <p className="mb-6 rounded-xl bg-green-50 px-4 py-3 text-sm font-semibold text-green-800">
            Revisão registrada. O imóvel sai do próximo lembrete.
          </p>
        )}

        {ical === "novo" && (
          <p className="mb-6 rounded-xl bg-green-50 px-4 py-3 text-sm font-semibold text-green-800">
            Novo link iCal gerado. O link anterior não funciona mais: atualize-o
            no Airbnb.
          </p>
        )}

        {erro && (
          <p
            role="alert"
            className="mb-6 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700"
          >
            {erro === "ical"
              ? "Não foi possível gerar um novo link iCal."
              : "Não foi possível registrar a revisão."}
          </p>
        )}

        <section className="mb-8 rounded-3xl bg-white p-6 shadow-lg sm:p-8">
          <h2 className="text-xl font-bold text-slate-900">
            Conferência com o Airbnb
          </h2>

          <p className="mt-2 text-slate-600">
            {pricing.pricing_reviewed_at
              ? `Última conferência: ${formatDateTime(pricing.pricing_reviewed_at)}.`
              : "Os preços deste imóvel ainda não foram conferidos."}
          </p>

          <form action={confirmPricingReviewed} className="mt-5">
            <input type="hidden" name="propertyId" value={propertyId} />
            <button
              type="submit"
              className="rounded-xl bg-green-700 px-6 py-3 font-bold text-white transition hover:bg-green-800"
            >
              Conferi, preços estão iguais ao Airbnb
            </button>
          </form>
        </section>

        <HouseSettingsPanel
          propertyId={propertyId}
          initialBasePrice={Number(pricing.base_price)}
          initialWeekendPrice={
            pricing.weekend_price === null ? null : Number(pricing.weekend_price)
          }
          initialDefaultMinimumNights={
            pricing.minimum_nights === null ? null : Number(pricing.minimum_nights)
          }
          initialSiteDiscountPercent={Number(pricing.site_discount_percent)}
          propertyRules={propertyRules}
          globalRules={globalRules}
        />

        {!calendar ? (
          <p className="mb-8 rounded-3xl bg-white p-6 text-red-700 shadow-lg">
            Não foi possível calcular os preços deste imóvel.
          </p>
        ) : (
          <PricingCalendarApp
            propertyId={propertyId}
            initialStartDate={todayInBuzios}
            initialDays={CALENDAR_DAYS}
            initialNights={calendar.nights}
            siteDiscountPercent={calendar.siteDiscountPercent}
            defaultMinimumNights={defaultMinimumNights}
            todayInBuzios={todayInBuzios}
            warnings={calendar.warnings}
          />
        )}

        <section
          id="ical"
          className="scroll-mt-28 rounded-3xl bg-white p-6 shadow-lg sm:p-8"
        >
          <h2 className="text-xl font-bold text-slate-900">
            Link iCal para o Airbnb
          </h2>

          <p className="mt-2 text-slate-600">
            Este link envia ao Airbnb apenas os bloqueios manuais deste imóvel,
            com o título &quot;Bloqueado&quot;. Motivos e dados de hóspedes nunca
            são enviados, e as reservas que já vieram do Airbnb não são
            reenviadas.
          </p>

          {!icalPath ? (
            <p className="mt-4 text-red-700">
              Não foi possível carregar o link iCal.
            </p>
          ) : (
            <>
              <p className="mt-4 break-all rounded-xl bg-slate-100 px-4 py-3 font-mono text-xs text-slate-800">
                {icalPath}
              </p>

              <p className="mt-2 text-xs text-slate-500">
                Trate este link como uma senha: quem o tiver vê as datas
                bloqueadas.
                {icalExport?.lastFetchedAt
                  ? ` Último acesso: ${formatDateTime(icalExport.lastFetchedAt)}.`
                  : " Ainda não foi acessado."}
              </p>

              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                <CopyLinkButton path={icalPath} label="Copiar link iCal" />

                <form action={regenerateIcalLink}>
                  <input type="hidden" name="propertyId" value={propertyId} />
                  <button
                    type="submit"
                    className="w-full rounded-xl border border-red-300 px-5 py-3 font-bold text-red-700 transition hover:bg-red-50"
                  >
                    Gerar novo link (invalida o atual)
                  </button>
                </form>
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
