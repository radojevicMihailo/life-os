import { sourceLabel } from "@/modules/finance/ui/components/source-badge";
import {getAvailableCash} from "@/modules/finance/read-models/available-cash";
import {CashPreferencesForm} from "../planning/planning-forms";
import { FinancialValue } from "@/modules/finance/ui/components/finance-privacy";
import { PageHeader } from "@/modules/finance/ui/components/page-header";
import { getMutationOptions } from "@/modules/finance/read-models/forms";
import { getSettingsStatus } from "@/modules/finance/read-models/settings";
import { loadReadModelRuntime } from "@/modules/finance/read-models/runtime";
import { ArchiveCategoryForm, CategoryForm, ClearOverrideForm, CurrencyActivationForm, OverrideForm } from "./settings-forms";

const exports = [
  ["json", "Kompletan JSON"], ["transactions", "Transakcije CSV"], ["accounts", "Računi CSV"], ["budgets", "Budžeti CSV"], ["goals", "Ciljevi CSV"], ["positions", "Pozicije CSV"], ["lots", "Lotovi CSV"], ["investment-activity", "Investiciona aktivnost CSV"],
] as const;

export default async function SettingsPage() {
  const { dependencies } = await loadReadModelRuntime();
  const cash = await getAvailableCash(dependencies);
  const [settings, options] = await Promise.all([
    getSettingsStatus(dependencies),
    getMutationOptions(dependencies),
  ]);
  return <><PageHeader eyebrow="Sistem" title="Podešavanja">Status izvora, aktivne valute, ručne vrednosti i bezbedan izvoz podataka.</PageHeader>
    <section className="my-6 rounded-3xl border border-border bg-card p-5 sm:p-6">
      <h2 className="text-lg font-semibold">Brzi unos sa iPhone-a</h2>
      <p className="mt-2 text-sm text-muted-foreground">Prečica „Dodaj trošak“ traži samo iznos u RSD i kategoriju. Račun je Raffeisen RSD - tekući, a datum je današnji.</p>
      <a className="mt-4 inline-flex min-h-11 items-center rounded-xl border border-border px-4 text-sm font-medium" href="/api/finance/shortcut">Preuzmi iPhone prečicu</a>
      <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
        <li>Otvori ovu stranicu u Safariju na iPhone-u, preuzmi fajl i otvori ga iz preuzimanja. Ako se pojavi pregled, izaberi Podeli → Shortcuts.</li>
        <li>U aplikaciji Shortcuts izaberi Add Shortcut. Pri prvom unosu dozvoli povezivanje sa Life OS.</li>
        <li>Za brži pristup otvori detalje prečice i izaberi Add to Home Screen.</li>
      </ol>
      <p className="mt-3 text-xs text-muted-foreground">Prečica je lična i sadrži pristup za unos transakcija; nemoj je deliti. Potreban je internet. Ako veza pukne posle slanja, proveri transakcije pre ponovnog unosa.</p>
    </section>
    <section className="my-6 rounded-2xl border border-border p-5"><CashPreferencesForm accounts={cash.choices.map(a=>({id:a.id,name:a.name,included:a.included}))}/></section><div className="grid gap-6 xl:grid-cols-2"><section className="rounded-3xl border border-border bg-card p-5 sm:p-6"><h2 className="text-lg font-semibold">Valute i izvori podataka</h2>{settings.providerRuns.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">Još nema izvršenog osvežavanja izvora.</p> : <ul className="mt-4 space-y-3">{settings.providerRuns.map((run) => <li className="rounded-2xl bg-background/70 p-4" key={run.provider}><div className="flex justify-between gap-3"><span title={run.provider}>{sourceLabel(run.provider)}</span><span>{run.status === "valid" ? "Ažurno" : run.status === "failed" ? "Neuspešno" : "Delimično / u toku"}</span></div><p className="mt-2 text-xs text-muted-foreground">{run.finishedAt ? <>Poslednje osvežavanje: <time dateTime={run.finishedAt.toISOString()}>{run.finishedAt.toLocaleString("sr-Latn-RS", { timeZone: "Europe/Belgrade" })}</time></> : "Osvežavanje u toku"} · Preuzeto: {run.succeededCount}{run.failedCount > 0 ? ` · Neuspešno: ${run.failedCount}` : ""}</p></li>)}</ul>}<h3 className="mt-6 text-sm font-semibold">Aktivne valute</h3><div className="mt-3 flex flex-wrap gap-2">{settings.activeCurrencies.map((currency) => <span className="rounded-full border border-border px-3 py-1 text-xs" key={currency.code}>{currency.code}</span>)}</div><CurrencyActivationForm currencies={options.currencies} /></section><section className="rounded-3xl border border-border bg-card p-5 sm:p-6"><h2 className="text-lg font-semibold">Kategorije</h2><div className="mt-4"><CategoryForm /></div><ul className="mt-5 space-y-2">{options.categories.map((category) => <li className="flex items-center justify-between gap-3 rounded-xl bg-background/60 p-3" key={category.id}><span>{category.name}<small className="ml-2 text-muted-foreground">{category.classification === "income" ? "Prihod" : "Trošak"}{category.isActive ? "" : " · arhivirana"}</small></span>{category.isActive ? <ArchiveCategoryForm id={category.id} name={category.name} /> : null}</li>)}</ul></section><section className="rounded-3xl border border-border bg-card p-5 sm:p-6"><h2 className="text-lg font-semibold">Ručne vrednosti</h2><OverrideForm instruments={options.instruments} />{settings.overrides.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">Nema aktivnih ručnih kurseva ili cena.</p> : <ul className="mt-4 space-y-3">{settings.overrides.map((override) => <li className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-amber-300/10 p-4 text-sm" key={`${override.kind}-${override.instrumentId}-${override.baseCurrencyCode}`}><span>{override.kind === "exchange_rate" ? `${override.baseCurrencyCode}/${override.quoteCurrencyCode}` : override.instrumentId} · <FinancialValue>{override.value}</FinancialValue></span><ClearOverrideForm override={override} /></li>)}</ul>}</section></div><section className="mt-6 rounded-3xl border border-border bg-card p-5 sm:p-6"><h2 className="text-lg font-semibold">Izvoz podataka</h2><p className="mt-2 text-sm text-muted-foreground">Preuzimanja ne sadrže sesije, tokene, lozinke ni pristupne ključeve izvora podataka.</p><div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{exports.map(([dataset, label]) => <form action={`/finance/settings/exports/${dataset}`} key={dataset} method="post"><button className="min-h-11 w-full rounded-xl border border-border bg-muted/50 px-4 text-left text-sm font-medium" type="submit">{label}</button></form>)}</div></section></>;
}
