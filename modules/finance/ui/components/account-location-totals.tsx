import type { AccountLocationTotal } from "../../read-models/account-location-totals";
import { Money } from "./money";

export function AccountLocationTotals({ totals }: { totals: AccountLocationTotal[] }) {
  if (!totals.length) return null;

  return <section aria-label="Zbirovi po mestu" className="mt-6">
    <h2 className="text-lg font-semibold">Zbirovi po mestu</h2>
    <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {totals.map((total) => <article className="min-w-0 rounded-3xl border border-border bg-card p-5" key={`${total.currencyCode}-${total.name}`}>
        <h3 className="font-medium">{total.name}</h3>
        <p className="mt-3 break-words text-2xl font-semibold"><Money amount={total.nativeBalance} currencyCode={total.currencyCode} label={`Ukupno ${total.name}`} /></p>
        <p className="mt-2 text-xs leading-5 text-muted-foreground">{total.accountNames.join(" + ")}</p>
      </article>)}
    </div>
  </section>;
}
