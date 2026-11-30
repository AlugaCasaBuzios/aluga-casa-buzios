"use client";

import { useState } from "react";

const fieldClassName =
  "w-full rounded-xl border border-slate-300 px-4 py-3 text-slate-900 outline-none transition focus:border-blue-900 focus:ring-2 focus:ring-blue-100";

function formatCurrency(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  });
}

/**
 * Mesma fórmula de lib/pricing/calculateDynamicPrice.ts::applySiteDiscount,
 * extraída aqui como função pequena e pura para a prévia no cliente -
 * não importa o arquivo server-only inteiro, só repete a mesma conta.
 */
function previewSiteDiscount(
  priceBeforeDiscount: number,
  siteDiscountPercent: number
): number {
  if (siteDiscountPercent <= 0) {
    return priceBeforeDiscount;
  }
  return Math.round(priceBeforeDiscount * (1 - siteDiscountPercent / 100));
}

export interface PricingCalendarEditValues {
  price: string;
  minimumNights: string;
  availability: "manter" | "disponivel" | "bloqueado";
  reason: string;
}

interface PricingCalendarEditPanelProps {
  selectedDates: string[];
  siteDiscountPercent: number;
  isSaving: boolean;
  onClose: () => void;
  onSave: (values: PricingCalendarEditValues) => void;
  onResetPrice: () => void;
}

export default function PricingCalendarEditPanel({
  selectedDates,
  siteDiscountPercent,
  isSaving,
  onClose,
  onSave,
  onResetPrice,
}: PricingCalendarEditPanelProps) {
  const [price, setPrice] = useState("");
  const [minimumNights, setMinimumNights] = useState("");
  const [availability, setAvailability] =
    useState<PricingCalendarEditValues["availability"]>("manter");
  const [reason, setReason] = useState("");

  const numericPrice = Number(price.replace(",", "."));
  const hasValidPricePreview = price.trim() !== "" && Number.isFinite(numericPrice) && numericPrice > 0;

  if (selectedDates.length === 0) {
    return null;
  }

  const sortedDates = [...selectedDates].sort();
  const first = sortedDates[0]!;
  const last = sortedDates[sortedDates.length - 1]!;

  const rangeLabel =
    first === last
      ? formatDateLabel(first)
      : `${formatDateLabel(first)} a ${formatDateLabel(last)} (${sortedDates.length} noites)`;

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    onSave({ price, minimumNights, availability, reason });
  }

  const panelContent = (
    <PanelContent
      rangeLabel={rangeLabel}
      onClose={onClose}
      price={price}
      setPrice={setPrice}
      minimumNights={minimumNights}
      setMinimumNights={setMinimumNights}
      availability={availability}
      setAvailability={setAvailability}
      reason={reason}
      setReason={setReason}
      hasValidPricePreview={hasValidPricePreview}
      numericPrice={numericPrice}
      siteDiscountPercent={siteDiscountPercent}
      isSaving={isSaving}
      onResetPrice={onResetPrice}
      onSubmit={handleSubmit}
    />
  );

  return (
    <>
      {/* Painel lateral (lg e acima) */}
      <aside className="hidden lg:block lg:w-80 lg:flex-shrink-0">
        <div className="sticky top-6 rounded-3xl bg-white p-6 shadow-lg">
          {panelContent}
        </div>
      </aside>

      {/* Gaveta inferior (abaixo de lg) */}
      <div className="fixed inset-x-0 bottom-0 z-40 max-h-[80vh] overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl lg:hidden">
        {panelContent}
      </div>
    </>
  );
}

function formatDateLabel(date: string): string {
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}

interface PanelContentProps {
  rangeLabel: string;
  onClose: () => void;
  price: string;
  setPrice: (value: string) => void;
  minimumNights: string;
  setMinimumNights: (value: string) => void;
  availability: PricingCalendarEditValues["availability"];
  setAvailability: (value: PricingCalendarEditValues["availability"]) => void;
  reason: string;
  setReason: (value: string) => void;
  hasValidPricePreview: boolean;
  numericPrice: number;
  siteDiscountPercent: number;
  isSaving: boolean;
  onResetPrice: () => void;
  onSubmit: (event: React.FormEvent) => void;
}

/**
 * Declarado no nível do módulo (não dentro de PricingCalendarEditPanel):
 * um componente redeclarado a cada render troca de identidade e faz o
 * React desmontar e remontar a árvore inteira - incluindo os inputs -
 * a cada tecla digitada, fazendo o campo perder o foco.
 */
function PanelContent({
  rangeLabel,
  onClose,
  price,
  setPrice,
  minimumNights,
  setMinimumNights,
  availability,
  setAvailability,
  reason,
  setReason,
  hasValidPricePreview,
  numericPrice,
  siteDiscountPercent,
  isSaving,
  onResetPrice,
  onSubmit,
}: PanelContentProps) {
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Editando
          </p>
          <h3 className="text-lg font-bold text-slate-900">{rangeLabel}</h3>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          aria-label="Fechar"
        >
          ✕
        </button>
      </div>

      <form onSubmit={onSubmit} className="mt-5 space-y-4">
        <div>
          <label className="mb-2 block text-sm font-bold text-slate-800">
            Preço por noite (R$)
          </label>
          <input
            type="text"
            inputMode="decimal"
            placeholder="Deixe vazio para não alterar"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            className={fieldClassName}
          />
          {hasValidPricePreview && (
            <p className="mt-2 text-xs text-slate-600">
              O hóspede vê{" "}
              <span className="font-bold text-emerald-700">
                {formatCurrency(
                  previewSiteDiscount(numericPrice, siteDiscountPercent)
                )}
              </span>{" "}
              no site
              {siteDiscountPercent > 0
                ? ` (${siteDiscountPercent}% de desconto já aplicado)`
                : ""}
              .
            </p>
          )}
        </div>

        <div>
          <label className="mb-2 block text-sm font-bold text-slate-800">
            Estadia mínima (noites)
          </label>
          <input
            type="number"
            min={1}
            max={30}
            placeholder="Deixe vazio para não alterar"
            value={minimumNights}
            onChange={(event) => setMinimumNights(event.target.value)}
            className={fieldClassName}
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-bold text-slate-800">
            Disponibilidade
          </label>
          <div className="flex flex-col gap-2">
            {(
              [
                ["manter", "Não alterar"],
                ["disponivel", "Disponível"],
                ["bloqueado", "Bloqueado"],
              ] as const
            ).map(([value, label]) => (
              <label
                key={value}
                className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5"
              >
                <input
                  type="radio"
                  name="availability"
                  value={value}
                  checked={availability === value}
                  onChange={() => setAvailability(value)}
                  className="h-4 w-4"
                />
                <span className="text-sm font-semibold text-slate-800">
                  {label}
                </span>
              </label>
            ))}
          </div>
        </div>

        {availability === "bloqueado" && (
          <div>
            <label className="mb-2 block text-sm font-bold text-slate-800">
              Motivo do bloqueio (privado)
            </label>
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={2}
              className={fieldClassName}
              placeholder="Nunca aparece no site público"
            />
          </div>
        )}

        <div className="flex flex-col gap-2 pt-2">
          <button
            type="submit"
            disabled={isSaving}
            className="rounded-xl bg-blue-950 px-6 py-3 font-bold text-white transition hover:bg-blue-900 disabled:opacity-60"
          >
            {isSaving ? "Salvando..." : "Salvar"}
          </button>

          <button
            type="button"
            disabled={isSaving}
            onClick={onResetPrice}
            className="rounded-xl border border-slate-300 bg-white px-6 py-3 font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            Voltar ao preço calculado
          </button>
        </div>
      </form>
    </>
  );
}
