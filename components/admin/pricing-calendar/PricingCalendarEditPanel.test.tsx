// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import PricingCalendarEditPanel from "./PricingCalendarEditPanel";

afterEach(() => {
  cleanup();
});

/**
 * Regressão: PanelContent era declarado dentro de
 * PricingCalendarEditPanel, então cada re-render (cada tecla digitada)
 * criava um componente com identidade nova e o React desmontava e
 * remontava os inputs, fazendo o campo perder o foco a cada caractere.
 */
describe("PricingCalendarEditPanel", () => {
  it("mantém o foco ao digitar vários caracteres no preço e na estadia mínima", async () => {
    const user = userEvent.setup();

    render(
      <PricingCalendarEditPanel
        selectedDates={["2026-12-28"]}
        siteDiscountPercent={10}
        isSaving={false}
        onClose={() => {}}
        onSave={() => {}}
        onResetPrice={() => {}}
      />
    );

    const priceInputs = screen.getAllByPlaceholderText(
      "Deixe vazio para não alterar"
    );
    const priceInput = priceInputs[0]!;

    await user.click(priceInput);
    await user.keyboard("1250");

    expect((priceInput as HTMLInputElement).value).toBe("1250");
    expect(document.activeElement).toBe(priceInput);

    const minimumNightsInputs = screen.getAllByDisplayValue("");
    const minimumNightsInput = minimumNightsInputs.find(
      (input) => (input as HTMLInputElement).type === "number"
    ) as HTMLInputElement;

    await user.click(minimumNightsInput);
    await user.keyboard("4");

    expect(minimumNightsInput.value).toBe("4");
    expect(document.activeElement).toBe(minimumNightsInput);
  });

  it("não chama onSave enquanto o usuário digita", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    render(
      <PricingCalendarEditPanel
        selectedDates={["2026-12-28"]}
        siteDiscountPercent={10}
        isSaving={false}
        onClose={() => {}}
        onSave={onSave}
        onResetPrice={() => {}}
      />
    );

    const priceInput = screen.getAllByPlaceholderText(
      "Deixe vazio para não alterar"
    )[0]!;

    await user.click(priceInput);
    await user.keyboard("1250");

    expect(onSave).not.toHaveBeenCalled();
  });
});
