import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { AccountLocationTotals } from "@/modules/finance/ui/components/account-location-totals";
import { FinancePrivacyProvider } from "@/modules/finance/ui/components/finance-privacy";

const totals = [{ name: "Raffeisen EUR", nativeBalance: "1234.56", currencyCode: "EUR", accountNames: ["Raffeisen EUR - tekući", "Raffeisen EUR - štednja"] }];

it("shows the location total in its original currency with the accounts it includes", () => {
  const html = renderToStaticMarkup(<AccountLocationTotals totals={totals} />);
  expect(html).toContain("Raffeisen EUR");
  expect(html).toContain("1.234,56");
  expect(html).toContain("Raffeisen EUR - tekući");
  expect(html).toContain("Raffeisen EUR - štednja");
});

it("hides totals and accessible amounts in private mode", () => {
  const html = renderToStaticMarkup(<FinancePrivacyProvider><AccountLocationTotals totals={totals} /></FinancePrivacyProvider>);
  expect(html).toContain("Finansijski podatak sakriven");
  expect(html).not.toContain("1234.56");
  expect(html).not.toContain("1.234,56");
});

it("does not render an empty summary section", () => {
  expect(renderToStaticMarkup(<AccountLocationTotals totals={[]} />)).toBe("");
});
