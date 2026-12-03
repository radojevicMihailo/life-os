import Decimal from "decimal.js";

import type { AccountReadModelItem } from "./accounts";
import { canonicalDecimal } from "./common";

export interface AccountLocationTotal {
  name: string;
  currencyCode: string;
  nativeBalance: string;
  accountNames: string[];
}

type LocationAccount = Pick<AccountReadModelItem, "name" | "currencyCode" | "nativeBalance"> & { classification: string };
const ExactDecimal = Decimal.clone({ precision: 80 });

export function summarizeAccountLocations(accounts: LocationAccount[]): AccountLocationTotal[] {
  const groups = new Map<string, { name: string; accounts: LocationAccount[] }>();

  for (const account of accounts) {
    if (account.classification !== "asset") continue;
    const name = account.name.replace(/\s*[-–—]\s*(?:tekući|tekuci|štednja|stednja)\s*$/iu, "").trim();
    const key = JSON.stringify([account.currencyCode, name.toLocaleLowerCase("sr-Latn").replace(/\s+/g, " ")]);
    const group = groups.get(key) ?? { name, accounts: [] };
    group.accounts.push(account);
    groups.set(key, group);
  }

  return [...groups.values()].filter((group) => group.accounts.length > 1).map((group) => ({
    name: group.name,
    currencyCode: group.accounts[0].currencyCode,
    nativeBalance: canonicalDecimal(group.accounts.reduce((sum, account) => sum.plus(account.nativeBalance), new ExactDecimal(0))),
    accountNames: group.accounts.map((account) => account.name),
  }));
}
