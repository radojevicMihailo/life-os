import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { belgradeDayKey } from "@/lib/day";
import { routineGuideHref } from "@/lib/routines/links";
import { historyPageSize, loadHistory } from "@/lib/routines/store";
import { RoutinePurpose, RoutineSymbol } from "../_components/appearance";

const format = new Intl.DateTimeFormat("sr-Latn-RS", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Belgrade" });

export default async function RoutineHistory({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const value = Number((await searchParams).page);
  const page = Number.isInteger(value) && value >= 1 && value <= 100000 ? value : 1;
  const runs = await loadHistory(page);
  const today = belgradeDayKey(new Date());
  return <div className="mx-auto max-w-3xl space-y-5 pb-6">
    <Link className="inline-flex min-h-10 items-center text-sm text-muted-foreground hover:underline" href="/routines"><ChevronLeft className="size-4" />Rutine</Link>
    <h1 className="text-3xl font-semibold">Istorija rutina</h1>
    {!runs.length && <p className="text-sm text-muted-foreground">Ovde ćeš videti započete rutine i ishod svakog koraka.</p>}
    {runs.slice(0, historyPageSize).map(r => {
      const done = r.results.filter(s => s.status === "done").length;
      return <details key={r.id} className="border-t pt-4 text-sm">
        <summary className="cursor-pointer">
          <span className="ml-1 inline-flex max-w-full items-center gap-3 align-middle">
            <RoutineSymbol plan={r.plan} />
            <span className="min-w-0 break-words"><strong>{r.plan.title}</strong> · {r.period}
              <span className="block text-muted-foreground">{format.format(r.startedAt!)} · Urađeno {done}/{r.plan.steps.length} · Preskočeno {r.results.length - done}</span>
            </span>
          </span>
        </summary>
        <RoutinePurpose purpose={r.plan.purpose} expanded />
        <ol className="mt-2 divide-y divide-border/50">{r.plan.steps.map(step => {
          const result = r.results.find(s => s.id === step.id);
          return <li key={step.id} className="flex justify-between gap-3 py-2"><span className="break-words">{step.title}</span>
            <span className="shrink-0 text-muted-foreground">{!result ? "Nezavršeno" : result.status === "done" ? "Urađeno" : "Preskočeno"}</span>
          </li>;
        })}</ol>
        {r.day === today && r.selected && <div className="mt-1 flex flex-wrap gap-x-4 font-medium text-primary">
          <Link href={routineGuideHref(r.routineId)} className="inline-flex min-h-11 items-center hover:underline">Otvori vodič</Link>
          <Link href={`/routines/edit?id=${r.routineId}&mode=today`} className="inline-flex min-h-11 items-center hover:underline">Promeni samo za danas</Link>
        </div>}
      </details>;
    })}
    <nav className="flex gap-5 text-sm underline">
      {page > 1 && <Link href={"/routines/history?page=" + (page - 1)}>Novije</Link>}
      {runs.length > historyPageSize && <Link href={"/routines/history?page=" + (page + 1)}>Starije</Link>}
    </nav>
  </div>;
}
