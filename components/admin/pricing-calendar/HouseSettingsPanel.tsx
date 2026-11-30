"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";

import {
  deletePropertySpecialRule,
  savePropertySpecialRule,
  saveHouseSettings,
  type PropertySpecialRuleInput,
} from "@/app/admin/precos/[propertyId]/actions";

const fieldClassName =
  "w-full rounded-xl border border-slate-300 px-4 py-3 text-slate-900 outline-none transition focus:border-blue-900 focus:ring-2 focus:ring-blue-100";

export interface PropertySpecialRuleRow {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  multiplier: number;
  nightlyPrice: number | null;
  minimumNights: number;
  priority: number;
  label: string;
}

export interface GlobalSpecialRuleRow {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
}

interface HouseSettingsPanelProps {
  propertyId: string;
  initialBasePrice: number;
  initialWeekendPrice: number | null;
  initialDefaultMinimumNights: number | null;
  initialSiteDiscountPercent: number;
  propertyRules: PropertySpecialRuleRow[];
  globalRules: GlobalSpecialRuleRow[];
}

function formatDate(date: string): string {
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}

function emptyRuleForm(): PropertySpecialRuleInput {
  return {
    propertyId: "",
    name: "",
    startDate: "",
    endDate: "",
    priceMode: "multiplier",
    multiplier: 1.3,
    nightlyPrice: undefined,
    minimumNights: 2,
    priority: 10,
    label: "",
  };
}

export default function HouseSettingsPanel({
  propertyId,
  initialBasePrice,
  initialWeekendPrice,
  initialDefaultMinimumNights,
  initialSiteDiscountPercent,
  propertyRules,
  globalRules,
}: HouseSettingsPanelProps) {
  const [isSavingSettings, startSavingSettings] = useTransition();
  const [isSavingRule, startSavingRule] = useTransition();
  const [toast, setToast] = useState<
    { message: string; tone: "success" | "error" } | null
  >(null);

  const [basePrice, setBasePrice] = useState(String(initialBasePrice));
  const [weekendPrice, setWeekendPrice] = useState(
    initialWeekendPrice !== null ? String(initialWeekendPrice) : ""
  );
  const [defaultMinimumNights, setDefaultMinimumNights] = useState(
    initialDefaultMinimumNights !== null
      ? String(initialDefaultMinimumNights)
      : ""
  );
  const [siteDiscountPercent, setSiteDiscountPercent] = useState(
    String(initialSiteDiscountPercent)
  );

  const [editingRule, setEditingRule] =
    useState<PropertySpecialRuleInput | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    if (!editingRule) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setEditingRule(null);
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [editingRule]);

  function handleSaveSettings(event: React.FormEvent) {
    event.preventDefault();

    startSavingSettings(async () => {
      const result = await saveHouseSettings({
        propertyId,
        basePrice: Number(basePrice.replace(",", ".")),
        weekendPrice:
          weekendPrice.trim() === ""
            ? null
            : Number(weekendPrice.replace(",", ".")),
        defaultMinimumNights:
          defaultMinimumNights.trim() === ""
            ? null
            : Number(defaultMinimumNights),
        siteDiscountPercent: Number(siteDiscountPercent.replace(",", ".")),
      });

      setToast(
        result.ok
          ? { message: "Configurações salvas.", tone: "success" }
          : { message: result.error, tone: "error" }
      );
    });
  }

  function handleSaveRule(event: React.FormEvent) {
    event.preventDefault();
    if (!editingRule) return;

    startSavingRule(async () => {
      const result = await savePropertySpecialRule({
        ...editingRule,
        propertyId,
      });

      setToast(
        result.ok
          ? { message: "Período especial salvo.", tone: "success" }
          : { message: result.error, tone: "error" }
      );

      if (result.ok) {
        setEditingRule(null);
      }
    });
  }

  function handleDeleteRule(ruleId: string) {
    if (!window.confirm("Excluir este período especial?")) return;

    startSavingRule(async () => {
      const result = await deletePropertySpecialRule(propertyId, ruleId);
      setToast(
        result.ok
          ? { message: "Período especial excluído.", tone: "success" }
          : { message: result.error, tone: "error" }
      );
    });
  }

  return (
    <section className="mb-8 rounded-3xl bg-white p-6 shadow-lg sm:p-8">
      <h2 className="text-xl font-bold text-slate-900">Configurações da casa</h2>

      <form
        onSubmit={handleSaveSettings}
        className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div>
          <label className="mb-2 block text-sm font-bold text-slate-800">
            Preço base (R$)
          </label>
          <input
            type="text"
            inputMode="decimal"
            value={basePrice}
            onChange={(event) => setBasePrice(event.target.value)}
            className={fieldClassName}
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-bold text-slate-800">
            Preço de fim de semana (sex/sáb)
          </label>
          <input
            type="text"
            inputMode="decimal"
            placeholder="Vazio = sem preço fixo"
            value={weekendPrice}
            onChange={(event) => setWeekendPrice(event.target.value)}
            className={fieldClassName}
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-bold text-slate-800">
            Estadia mínima padrão
          </label>
          <input
            type="number"
            min={1}
            value={defaultMinimumNights}
            onChange={(event) => setDefaultMinimumNights(event.target.value)}
            className={fieldClassName}
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-bold text-slate-800">
            Desconto do site (%)
          </label>
          <input
            type="number"
            min={0}
            max={50}
            value={siteDiscountPercent}
            onChange={(event) => setSiteDiscountPercent(event.target.value)}
            className={fieldClassName}
          />
        </div>

        <div className="sm:col-span-2 lg:col-span-4">
          <button
            type="submit"
            disabled={isSavingSettings}
            className="rounded-xl bg-blue-950 px-6 py-3 font-bold text-white transition hover:bg-blue-900 disabled:opacity-60"
          >
            {isSavingSettings ? "Salvando..." : "Salvar configurações"}
          </button>
        </div>
      </form>

      <div className="mt-8 border-t border-slate-200 pt-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-lg font-bold text-slate-900">
            Períodos especiais deste imóvel
          </h3>

          <button
            type="button"
            onClick={() =>
              setEditingRule({ ...emptyRuleForm(), propertyId })
            }
            className="inline-flex items-center justify-center rounded-xl bg-blue-950 px-5 py-2.5 font-bold text-white transition hover:bg-blue-900"
            style={{ color: "#ffffff" }}
          >
            Novo período
          </button>
        </div>

        {propertyRules.length === 0 ? (
          <p className="mt-4 text-sm text-slate-600">
            Nenhum período especial exclusivo deste imóvel.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-200">
            {propertyRules.map((rule) => (
              <li
                key={rule.id}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-semibold text-slate-900">{rule.name}</p>
                  <p className="text-sm text-slate-600">
                    {formatDate(rule.startDate)} até {formatDate(rule.endDate)}
                    {" — "}
                    {rule.nightlyPrice !== null
                      ? `${rule.nightlyPrice.toLocaleString("pt-BR", {
                          style: "currency",
                          currency: "BRL",
                        })}/noite`
                      : `+${Math.round((rule.multiplier - 1) * 100)}%`}
                  </p>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setEditingRule({
                        propertyId,
                        id: rule.id,
                        name: rule.name,
                        startDate: rule.startDate,
                        endDate: rule.endDate,
                        priceMode: rule.nightlyPrice !== null ? "fixed" : "multiplier",
                        multiplier: rule.multiplier,
                        nightlyPrice: rule.nightlyPrice ?? undefined,
                        minimumNights: rule.minimumNights,
                        priority: rule.priority,
                        label: rule.label,
                      })
                    }
                    className="rounded-lg bg-blue-950 px-4 py-2 text-sm font-bold text-white transition hover:bg-blue-900"
                    style={{ color: "#ffffff" }}
                  >
                    Editar
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteRule(rule.id)}
                    className="rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-sm font-bold text-red-700 transition hover:bg-red-100"
                  >
                    Excluir
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {globalRules.length > 0 && (
          <div className="mt-6 rounded-xl bg-slate-50 p-4">
            <p className="text-sm font-semibold text-slate-700">
              Períodos gerais que também afetam este imóvel (editáveis só em{" "}
              <Link
                href="/admin/periodos"
                className="font-bold text-blue-900 hover:underline"
              >
                Períodos especiais
              </Link>
              ):
            </p>
            <ul className="mt-2 space-y-1 text-sm text-slate-600">
              {globalRules.map((rule) => (
                <li key={rule.id}>
                  {rule.name} — {formatDate(rule.startDate)} a{" "}
                  {formatDate(rule.endDate)}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {editingRule && (
        <div
          role="presentation"
          className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/70 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setEditingRule(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="pricing-rule-dialog-title"
            className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl sm:p-8"
          >
            <h3
              id="pricing-rule-dialog-title"
              className="text-xl font-bold text-slate-900"
            >
              {editingRule.id ? "Editar período" : "Novo período"}
            </h3>

            <form onSubmit={handleSaveRule} className="mt-5 space-y-4">
              <div>
                <label className="mb-2 block text-sm font-bold text-slate-800">
                  Nome
                </label>
                <input
                  type="text"
                  required
                  value={editingRule.name}
                  onChange={(event) =>
                    setEditingRule({ ...editingRule, name: event.target.value })
                  }
                  className={fieldClassName}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-bold text-slate-800">
                    Início
                  </label>
                  <input
                    type="date"
                    required
                    value={editingRule.startDate}
                    onChange={(event) =>
                      setEditingRule({
                        ...editingRule,
                        startDate: event.target.value,
                      })
                    }
                    className={fieldClassName}
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-bold text-slate-800">
                    Fim
                  </label>
                  <input
                    type="date"
                    required
                    value={editingRule.endDate}
                    onChange={(event) =>
                      setEditingRule({
                        ...editingRule,
                        endDate: event.target.value,
                      })
                    }
                    className={fieldClassName}
                  />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-bold text-slate-800">
                  Tipo de preço
                </label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="radio"
                      checked={editingRule.priceMode === "multiplier"}
                      onChange={() =>
                        setEditingRule({ ...editingRule, priceMode: "multiplier" })
                      }
                    />
                    Acréscimo (%)
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="radio"
                      checked={editingRule.priceMode === "fixed"}
                      onChange={() =>
                        setEditingRule({ ...editingRule, priceMode: "fixed" })
                      }
                    />
                    Preço fixo por noite
                  </label>
                </div>
              </div>

              {editingRule.priceMode === "multiplier" ? (
                <div>
                  <label className="mb-2 block text-sm font-bold text-slate-800">
                    Multiplicador (1.35 = +35%)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={0.01}
                    required
                    value={editingRule.multiplier ?? ""}
                    onChange={(event) =>
                      setEditingRule({
                        ...editingRule,
                        multiplier: Number(event.target.value),
                      })
                    }
                    className={fieldClassName}
                  />
                </div>
              ) : (
                <div>
                  <label className="mb-2 block text-sm font-bold text-slate-800">
                    Preço fixo por noite (R$)
                  </label>
                  <input
                    type="number"
                    step="1"
                    min={1}
                    required
                    value={editingRule.nightlyPrice ?? ""}
                    onChange={(event) =>
                      setEditingRule({
                        ...editingRule,
                        nightlyPrice: Number(event.target.value),
                      })
                    }
                    className={fieldClassName}
                  />
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-2 block text-sm font-bold text-slate-800">
                    Mínimo de noites
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={editingRule.minimumNights}
                    onChange={(event) =>
                      setEditingRule({
                        ...editingRule,
                        minimumNights: Number(event.target.value),
                      })
                    }
                    className={fieldClassName}
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-bold text-slate-800">
                    Prioridade
                  </label>
                  <input
                    type="number"
                    value={editingRule.priority}
                    onChange={(event) =>
                      setEditingRule({
                        ...editingRule,
                        priority: Number(event.target.value),
                      })
                    }
                    className={fieldClassName}
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-bold text-slate-800">
                    Categoria
                  </label>
                  <input
                    type="text"
                    required
                    value={editingRule.label}
                    onChange={(event) =>
                      setEditingRule({ ...editingRule, label: event.target.value })
                    }
                    className={fieldClassName}
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setEditingRule(null)}
                  className="rounded-xl border border-slate-300 px-6 py-3 font-bold text-slate-700 transition hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingRule}
                  className="rounded-xl bg-blue-950 px-6 py-3 font-bold text-white transition hover:bg-blue-900 disabled:opacity-60"
                  style={{ color: "#ffffff" }}
                >
                  {isSavingRule ? "Salvando..." : "Salvar período"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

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
