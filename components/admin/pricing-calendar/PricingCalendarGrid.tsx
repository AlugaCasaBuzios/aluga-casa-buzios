"use client";

import type { PriceCalendarNight } from "@/lib/pricing/getPriceCalendar";

const WEEKDAY_LABELS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

const MONTH_LABELS = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

function addDaysToDateOnly(date: string, days: number): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

function formatCurrencyShort(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  });
}

interface MonthSection {
  year: number;
  month: number; // 1-12
  dates: Array<string | null>; // null = célula vazia antes do dia 1
}

function buildMonths(nights: PriceCalendarNight[]): MonthSection[] {
  const byMonth = new Map<string, MonthSection>();

  for (const night of nights) {
    const [yearText, monthText] = night.date.split("-");
    const year = Number(yearText);
    const month = Number(monthText);
    const key = `${year}-${month}`;

    let section = byMonth.get(key);

    if (!section) {
      const firstOfMonth = `${year}-${String(month).padStart(2, "0")}-01`;
      const firstWeekday = new Date(
        `${firstOfMonth}T00:00:00Z`
      ).getUTCDay();

      section = {
        year,
        month,
        dates: new Array(firstWeekday).fill(null),
      };

      byMonth.set(key, section);
    }

    section.dates.push(night.date);
  }

  return Array.from(byMonth.values()).sort((a, b) =>
    a.year !== b.year ? a.year - b.year : a.month - b.month
  );
}

export type PricingCalendarCellState =
  | "livre"
  | "airbnb"
  | "manual"
  | "preco-personalizado"
  | "passada";

function resolveCellState(
  night: PriceCalendarNight,
  todayInBuzios: string
): PricingCalendarCellState {
  if (night.date < todayInBuzios) {
    return "passada";
  }
  if (night.availability === "airbnb") {
    return "airbnb";
  }
  if (night.availability === "manual") {
    return "manual";
  }
  if (night.isManualPrice) {
    return "preco-personalizado";
  }
  return "livre";
}

const CELL_CLASSES: Record<PricingCalendarCellState, string> = {
  livre: "bg-white hover:bg-blue-50",
  airbnb: "bg-slate-300 text-slate-800",
  manual: "bg-amber-200 text-amber-900",
  "preco-personalizado": "bg-emerald-100 text-emerald-900 hover:bg-emerald-200",
  passada: "bg-slate-50 text-slate-400",
};

interface PricingCalendarGridProps {
  nightsByDate: Map<string, PriceCalendarNight>;
  orderedDates: string[];
  defaultMinimumNights: number;
  selectedDates: Set<string>;
  todayInBuzios: string;
  onDayPointerDown: (date: string) => void;
  onDayPointerEnter: (date: string) => void;
  onDayPointerUp: () => void;
  onWeekdayHeaderClick: (year: number, month: number, weekday: number) => void;
}

export default function PricingCalendarGrid({
  nightsByDate,
  orderedDates,
  defaultMinimumNights,
  selectedDates,
  todayInBuzios,
  onDayPointerDown,
  onDayPointerEnter,
  onDayPointerUp,
  onWeekdayHeaderClick,
}: PricingCalendarGridProps) {
  const nights = orderedDates
    .map((date) => nightsByDate.get(date))
    .filter((night): night is PriceCalendarNight => Boolean(night));

  const months = buildMonths(nights);

  return (
    <div
      className="max-h-[70vh] overflow-y-auto rounded-2xl border border-slate-200"
      onPointerUp={onDayPointerUp}
      onPointerLeave={onDayPointerUp}
    >
      {months.map((section) => (
        <div key={`${section.year}-${section.month}`} className="p-4 sm:p-5">
          <h3 className="mb-3 text-lg font-bold text-slate-900">
            {MONTH_LABELS[section.month - 1]} de {section.year}
          </h3>

          <div className="grid grid-cols-7 gap-px rounded-xl bg-slate-200">
            {WEEKDAY_LABELS.map((label, weekdayIndex) => (
              <button
                key={label}
                type="button"
                onClick={() =>
                  onWeekdayHeaderClick(
                    section.year,
                    section.month,
                    weekdayIndex
                  )
                }
                className="bg-slate-100 py-2 text-center text-xs font-bold uppercase text-slate-600 transition hover:bg-blue-100 hover:text-blue-900"
                title={`Selecionar todas as ${label} de ${MONTH_LABELS[section.month - 1]}`}
              >
                {label}
              </button>
            ))}

            {section.dates.map((date, index) => {
              if (!date) {
                return (
                  <div key={`empty-${index}`} className="bg-white" />
                );
              }

              const night = nightsByDate.get(date);
              if (!night) {
                return <div key={date} className="bg-white" />;
              }

              const state = resolveCellState(night, todayInBuzios);
              const isPast = state === "passada";
              const isSelected = selectedDates.has(date);

              const previousDate = addDaysToDateOnly(date, -1);
              const nextDate = addDaysToDateOnly(date, 1);
              const previousNight = nightsByDate.get(previousDate);
              const nextNight = nightsByDate.get(nextDate);

              const isAirbnbRunStart =
                state === "airbnb" &&
                (!previousNight || previousNight.availability !== "airbnb");
              const isAirbnbRunEnd =
                state === "airbnb" &&
                (!nextNight || nextNight.availability !== "airbnb");

              const dayNumber = Number(date.slice(8, 10));

              return (
                <button
                  key={date}
                  type="button"
                  disabled={isPast}
                  onPointerDown={() => !isPast && onDayPointerDown(date)}
                  onPointerEnter={() => !isPast && onDayPointerEnter(date)}
                  className={[
                    // touch-none só nas células: o arrastar com o dedo
                    // dentro da grade seleciona datas em vez de rolar a
                    // página. Fora das células (cabeçalho, margens), a
                    // rolagem continua normal.
                    "touch-none flex min-h-16 flex-col items-start gap-0.5 p-1.5 text-left transition sm:min-h-20 sm:p-2",
                    CELL_CLASSES[state],
                    isSelected ? "ring-2 ring-inset ring-blue-700" : "",
                    isAirbnbRunStart ? "rounded-l-lg" : "",
                    isAirbnbRunEnd ? "rounded-r-lg" : "",
                    isPast ? "cursor-default" : "cursor-pointer",
                  ].join(" ")}
                >
                  <span className="text-sm font-bold">{dayNumber}</span>

                  {state !== "airbnb" && (
                    <span className="text-[11px] font-semibold leading-tight sm:text-xs">
                      {formatCurrencyShort(night.sitePrice)}
                    </span>
                  )}

                  {state !== "airbnb" &&
                    night.minimumNights !== defaultMinimumNights && (
                      <span className="text-[10px] leading-tight text-current/70">
                        mín. {night.minimumNights}
                      </span>
                    )}

                  {state === "airbnb" && isAirbnbRunStart && (
                    <span className="text-[10px] font-bold uppercase tracking-wide">
                      Airbnb
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
