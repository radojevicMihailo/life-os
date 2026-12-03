import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
vi.mock("@/modules/finance/ui/actions/transactions", () => ({
  createTransactionAction: async () => ({ ok: true, value: { id: "unused" } }),
  correctTransactionAction: async () => ({ ok: true, value: { id: "unused" } }),
  deleteTransactionAction: async () => ({ ok: true, value: { id: "unused" } }),
}));
import { TransactionForm } from "@/app/finance/transactions/transaction-form";

const preferredBank = { id: "raiffeisen", name: "Raiffeisen RSD - tekući", classification: "asset", currencyCode: "RSD", isActive: true, transactionCount: 10 };
const cash = { id: "cash", name: "Gotovina RSD", classification: "asset", currencyCode: "RSD", isActive: true, transactionCount: 1 };

it.each(["Raiffeisen RSD - tekući", "Raffeisen RSD - tekući"])("preselects the RSD current account named %s for a new transaction", (name) => {
  const html = renderToStaticMarkup(createElement(TransactionForm, { accounts: [cash, { ...preferredBank, name }], categories: [] }));
  expect(html).toContain('value="raiffeisen" selected=""');
});

it("lists cash first, then accounts by descending transaction count and name for ties", () => {
  const accounts = [
    { ...preferredBank, id: "unused", name: "Bez prometa", transactionCount: 0 },
    { ...preferredBank, id: "z", name: "Z banka", transactionCount: 20 },
    preferredBank,
    cash,
    { ...preferredBank, id: "a", name: "A banka", transactionCount: 20 },
    { ...preferredBank, id: "archived", name: "Arhiviran", isActive: false, transactionCount: 100 },
  ];
  const html = renderToStaticMarkup(createElement(TransactionForm, { accounts, categories: [] }));
  const select = html.match(/<select[^>]*name="accountId"[^>]*>(.*?)<\/select>/)![1];
  expect([...select.matchAll(/<option[^>]*value="([^"]+)"/g)].map((match) => match[1])).toEqual(["cash", "a", "z", "raiffeisen", "unused"]);
});

it("leaves the account unselected when the preferred account is archived or absent", () => {
  for (const accounts of [[cash], [cash, { ...preferredBank, isActive: false }]]) {
    const html = renderToStaticMarkup(createElement(TransactionForm, { accounts, categories: [] }));
    expect(html).toContain('value="" selected=""');
  }
});

it("opens an expense editor with editable account/category and the saved amount, description and local date", () => {
  const html = renderToStaticMarkup(createElement(TransactionForm, {
    accounts: [preferredBank, { id: "bank", name: "Banka", classification: "asset", currencyCode: "EUR", isActive: true }],
    categories: [{ id: "food", name: "Hrana", classification: "expense", isActive: true }],
    transaction: { id: "tx-1", type: "expense", description: "Ručak", occurredAt: new Date("2026-10-13T22:30:00Z"), correctionDraft: { operation: "expense", accountId: "bank", categoryId: "food", amount: "25.5" } },
  }));
  expect(html).toMatch(/<select[^>]*name="accountId"/);
  expect(html).toMatch(/<select[^>]*name="categoryId"/);
  expect(html).toContain('value="bank" selected=""');
  expect(html).toContain('value="food" selected=""');
  expect(html).toContain('value="25,5"');
  expect(html).toContain('value="Ručak"');
  expect(html).toContain('value="2026-10-14"');
  expect(html).toContain('name="originalId"');
  expect(html).toContain("Sačuvaj izmene");
});
