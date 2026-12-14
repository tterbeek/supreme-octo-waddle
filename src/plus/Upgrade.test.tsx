import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Plan } from "./billing";
import { PlusRow } from "./PlusBrand";
import { PlanChoice } from "./Upgrade";

describe("Plus presentation", () => {
  const purchase = vi.fn();
  const monthly: Plan = { price: "8,50 €", period: "month", purchase };
  const annual: Plan = { price: "CHF 101.95", period: "year", purchase };
  function render(plans: Plan[], busy = false) {
    return renderToStaticMarkup(
      <PlanChoice plans={plans} busy={busy} purchase={purchase} />,
    );
  }
  it("uses the supplied full prices and one explicit purchase action", () => {
    const html = render([monthly, annual]);
    expect(html).toContain("8,50 €");
    expect(html).toContain("CHF 101.95 billed annually");
    expect(html.match(/type="radio"/g)).toHaveLength(2);
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).toContain("Renews automatically");
    expect(purchase).not.toHaveBeenCalled();
  });
  it("handles single, missing and busy offerings", () => {
    expect(render([monthly])).toContain("8,50 € billed monthly");
    expect(render([])).toBe("");
    expect(render([{ ...monthly, price: " " }])).toBe("");
    expect(render([annual], true)).toMatch(/<button[^>]*disabled/);
  });
  it("names the mark and replaces the invitation for members", () => {
    const row = (active: boolean) => renderToStaticMarkup(
      <PlusRow active={active} onClick={vi.fn()} />,
    );
    expect(row(false)).toContain('aria-label="MoveNotes Plus"');
    expect(row(false)).toContain("More room for your memories.");
    expect(row(true)).toContain("Manage membership");
    expect(row(true)).not.toContain("More room");
  });
});
