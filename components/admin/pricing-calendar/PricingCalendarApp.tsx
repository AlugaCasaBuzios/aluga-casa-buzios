"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";

import {
  getCalendarWindow,
  saveCalendarEdits,
} from "@/app/admin/precos/[propertyId]/actions";
import {
  buildDateRange,
  selectSingleDate,
  selectWeekdayColumnInMonth,
} from "@/lib/pricing/calendarSelection";
import type { PriceCalendarNight } from "@/lib/pricing/getPriceCalendar";

import PricingCalendarGrid from "@/components/admin/pricing-calendar/PricingCalendarGrid";
import PricingCalendarEditPanel, {
  type PricingCalendarEditValues,
} from "@/components/admin/pricing-calendar/PricingCalendarEditPanel";

interface PricingCalendarAppProps {
  propertyId: string;
  initialStartDate: string;
  initialDays: number;
  initialNights: PriceCalendarNight[];
  siteDiscountPercent: number;
  defaultMinimumNights: number;
  todayInBuzios: string;
  warnings: string[];
}

const LOAD_MORE_MONTHS_DAYS = 90;

export default function PricingCalendarApp({
  propertyId,
  initialStartDate,
  initialDays,
  initialNights,
  siteDiscountPercent,
  defaultMinimumNights,
  todayInBuzios,
  warnings,
}: PricingCalendarAppProps) {
  const [nights, setNights] = useState(initialNights);
  const [windowStartDate] = useState(initialStartDate);
  const [windowDays, setWindowDays] = useState(initialDays);

  const [selectedDates, setSelectedDates] = useState<Set<string>>(
    new Set()
  );
  const [isSaving, startSaving] = useTransition();
  const [isLoadingMore, startLoadingMore] = useTransition();
  const [isRefreshingAirbnb, startRefreshingAirbnb] = useTransition();
  const [toast, setToast] = useState<
    { message: string; tone: "success" | "error" } | null
  >(null);

  const dragStateRef = useRef<{
    anchor: string;
    isDragging: boolean;
  } | null>(null);
  const [rangeAnchor, setRangeAnchor] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const nightsByDate = useMemo(() => {
    const map = new Map<string, PriceCalendarNight>();
    for (const night of nights) {
      map.set(night.date, night);
    }
    return map;
  }, [nights]);

  const orderedDates = useMemo(
    () => nights.map((night) => night.date),
    [nights]
  );

  function handlePointerDown(date: string) {
    dragStateRef.current = { anchor: date, isDragging: false };
    setSelectedDates(new Set(selectSingleDate(date)));
  }

  function handlePointerEnter(date: string) {
    const dragState = dragStateRef.current;
    if (!dragState) return;

    if (date !== dragState.anchor) {
      dragState.isDragging = true;
    }

    if (dragState.isDragging) {
      setSelectedDates(new Set(buildDateRange(dragState.anchor, date)));
    }
  }

  function handlePointerUp() {
    const dragState = dragStateRef.current;
    if (!dragState) return;

    if (dragState.isDragging) {
      // Arrastou: seleção já está completa. Próximo clique começa do zero.
      setRangeAnchor(null);
    } else {
      // Clique simples, sem arrastar: alterna entre "marcar início" e
      // "marcar fim" do intervalo.
      if (rangeAnchor === null || rangeAnchor === dragState.anchor) {
        setRangeAnchor(dragState.anchor);
        setSelectedDates(new Set(selectSingleDate(dragState.anchor)));
      } else {
        setSelectedDates(
          new Set(buildDateRange(rangeAnchor, dragState.anchor))
        );
        setRangeAnchor(null);
      }
    }

    dragStateRef.current = null;
  }

  function handleWeekdayHeaderClick(
    year: number,
    month: number,
    weekday: number
  ) {
    const dates = selectWeekdayColumnInMonth(year, month, weekday).filter(
      (date) => date >= todayInBuzios
    );
    setSelectedDates(new Set(dates));
    setRangeAnchor(null);
  }

  async function refreshWindow() {
    const calendar = await getCalendarWindow(
      propertyId,
      windowStartDate,
      windowDays
    );
    if (calendar) {
      setNights(calendar.nights);
    }
  }

  function handleSave(values: PricingCalendarEditValues) {
    const dates = Array.from(selectedDates);

    const price =
      values.price.trim() === ""
        ? undefined
        : Number(values.price.replace(",", "."));

    const minimumNights =
      values.minimumNights.trim() === ""
        ? undefined
        : Number(values.minimumNights);

    startSaving(async () => {
      const result = await saveCalendarEdits({
        propertyId,
        dates,
        price,
        minimumNights,
        availability:
          values.availability === "manter" ? undefined : values.availability,
        reason: values.availability === "bloqueado" ? values.reason : undefined,
      });

      if (!result.ok) {
        setToast({ message: result.error, tone: "error" });
        return;
      }

      await refreshWindow();
      setSelectedDates(new Set());

      const skippedMessage =
        result.skippedAirbnbCount > 0
          ? ` ${result.skippedAirbnbCount} data(s) ocupada(s) pelo Airbnb foram ignoradas.`
          : "";

      setToast({
        message: `${result.appliedCount} noite(s) atualizada(s).${skippedMessage}`,
        tone: "success",
      });
    });
  }

  function handleResetPrice() {
    const dates = Array.from(selectedDates);

    startSaving(async () => {
      const result = await saveCalendarEdits({
        propertyId,
        dates,
        resetPrice: true,
      });

      if (!result.ok) {
        setToast({ message: result.error, tone: "error" });
        return;
      }

      await refreshWindow();
      setSelectedDates(new Set());
      setToast({
        message: `${result.appliedCount} noite(s) voltaram ao preço calculado.`,
        tone: "success",
      });
    });
  }

  function handleRefreshAirbnb() {
    startRefreshingAirbnb(async () => {
      const calendar = await getCalendarWindow(
        propertyId,
        windowStartDate,
        windowDays
      );

      if (calendar) {
        setNights(calendar.nights);
        setToast({
          message: "Disponibilidade atualizada com o Airbnb.",
          tone: "success",
        });
      } else {
        setToast({
          message: "Não foi possível atualizar com o Airbnb agora.",
          tone: "error",
        });
      }
    });
  }

  function handleLoadMoreMonths() {
    startLoadingMore(async () => {
      const extendedDays = windowDays + LOAD_MORE_MONTHS_DAYS;
      const calendar = await getCalendarWindow(
        propertyId,
        windowStartDate,
        extendedDays
      );

      if (calendar) {
        setNights(calendar.nights);
        setWindowDays(extendedDays);
      } else {
        setToast({
          message: "Não foi possível carregar mais meses.",
          tone: "error",
        });
      }
    });
  }

  return (
    <section className="mb-8">
      {warnings.map((warning) => (
        <p
          key={warning}
          className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900"
        >
          {warning}
        </p>
      ))}

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1 rounded-3xl bg-white p-4 shadow-lg sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
              <LegendSwatch className="bg-white ring-1 ring-slate-300" label="Livre" />
              <LegendSwatch className="bg-slate-300" label="Ocupado (Airbnb)" />
              <LegendSwatch className="bg-amber-200" label="Bloqueio manual" />
              <LegendSwatch className="bg-emerald-100" label="Preço personalizado" />
              <LegendSwatch className="bg-slate-50" label="Data passada" />
            </div>

            <button
              type="button"
              onClick={handleRefreshAirbnb}
              disabled={isRefreshingAirbnb}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
            >
              {isRefreshingAirbnb ? "Atualizando..." : "Atualizar do Airbnb"}
            </button>
          </div>

          <PricingCalendarGrid
            nightsByDate={nightsByDate}
            orderedDates={orderedDates}
            defaultMinimumNights={defaultMinimumNights}
            selectedDates={selectedDates}
            todayInBuzios={todayInBuzios}
            onDayPointerDown={handlePointerDown}
            onDayPointerEnter={handlePointerEnter}
            onDayPointerUp={handlePointerUp}
            onWeekdayHeaderClick={handleWeekdayHeaderClick}
          />

          <div className="mt-4 flex justify-center">
            <button
              type="button"
              onClick={handleLoadMoreMonths}
              disabled={isLoadingMore}
              className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
            >
              {isLoadingMore ? "Carregando..." : "Carregar mais meses"}
            </button>
          </div>
        </div>

        <PricingCalendarEditPanel
          selectedDates={Array.from(selectedDates)}
          siteDiscountPercent={siteDiscountPercent}
          isSaving={isSaving}
          onClose={() => {
            setSelectedDates(new Set());
            setRangeAnchor(null);
          }}
          onSave={handleSave}
          onResetPrice={handleResetPrice}
        />
      </div>

      {toast && (
        <div
          role="status"
          className={`fixed bottom-6 right-6 z-[300] rounded-xl px-5 py-3 font-semibold shadow-lg ${
            toast.tone === "success"
              ? "bg-green-700 text-white"
              : "bg-red-700 text-white"
          }`}
        >
          {toast.message}
        </div>
      )}
    </section>
  );
}

function LegendSwatch({
  className,
  label,
}: {
  className: string;
  label: string;
}) {
  return (
    <span className="flex items-center gap-1.5 text-slate-600">
      <span className={`inline-block h-3 w-3 rounded ${className}`} />
      {label}
    </span>
  );
}
