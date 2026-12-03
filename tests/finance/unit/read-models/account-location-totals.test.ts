import { describe, expect, it } from "vitest";

import { summarizeAccountLocations } from "@/modules/finance/read-models/account-location-totals";

function account(id: string, name: string, currencyCode: string, nativeBalance: string, classification = "asset") {
  return { id, name, currencyCode, nativeBalance, classification };
}

describe("account location totals", () => {
  it("adds current and savings balances at the same place separately for each currency", () => {
    const totals = summarizeAccountLocations([
      account("cash", "Gotovina EUR", "EUR", "120.10"),
      account("cash-savings", "Gotovina EUR - stednja", "EUR", "80.20"),
      account("eur", "Raffeisen EUR - tekući", "EUR", "150.50"),
      account("eur-savings", "Raffeisen EUR - stednja", "EUR", "1000"),
      account("rsd", "Raffeisen RSD - tekući", "RSD", "15000"),
      account("rsd-savings", "Raffeisen RSD - štednja", "RSD", "5000"),
    ]);

    expect(totals).toEqual([
      { name: "Gotovina EUR", currencyCode: "EUR", nativeBalance: "200.3", accountNames: ["Gotovina EUR", "Gotovina EUR - stednja"] },
      { name: "Raffeisen EUR", currencyCode: "EUR", nativeBalance: "1150.5", accountNames: ["Raffeisen EUR - tekući", "Raffeisen EUR - stednja"] },
      { name: "Raffeisen RSD", currencyCode: "RSD", nativeBalance: "20000", accountNames: ["Raffeisen RSD - tekući", "Raffeisen RSD - štednja"] },
    ]);
  });

  it("keeps different banks, currencies and non-asset accounts out of a combined balance", () => {
    expect(summarizeAccountLocations([
      account("eur", "Banka - tekući", "EUR", "100"),
      account("rsd", "Banka - štednja", "RSD", "1000"),
      account("other", "Druga banka - štednja", "EUR", "500"),
      account("debt", "Banka - štednja", "EUR", "300", "liability"),
      account("receivable", "Banka", "EUR", "400", "receivable"),
    ])).toEqual([]);
  });

  it("handles spacing, letter case and dash variants without losing decimal precision or negative balances", () => {
    expect(summarizeAccountLocations([
      account("a", "Banka EUR – tekući", "EUR", "12345678901234567890.12"),
      account("b", "banka eur — štednja ", "EUR", "-0.02"),
    ])).toMatchObject([{ name: "Banka EUR", nativeBalance: "12345678901234567890.1" }]);
  });

  it("has no summaries when there are no accounts", () => {
    expect(summarizeAccountLocations([])).toEqual([]);
  });
});
