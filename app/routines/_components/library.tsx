"use client";

import Link from "next/link";
import { Archive, Check, ChevronDown, Copy, Ellipsis, ListOrdered, Pencil, Plus, Power, Undo2 } from "lucide-react";
import type { Routine } from "@/db/schema/routines";
import { routineGuideHref } from "@/lib/routines/links";
import { WEEKDAY_LABELS } from "@/lib/habits/schedule";
import { pendingSteps, scheduledTime, stepMinutes, stepTimes, type RoutineDay } from "@/lib/routines/model";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { RoutinePurpose, RoutineSymbol } from "./appearance";
import { useRoutineAction } from "./use-routine-action";

function weekdays(mask: number) {
  if (mask === 127) return "Svaki dan";
  if (mask === 31) return "Radni dani";
  if (mask === 96) return "Vikend";
  return WEEKDAY_LABELS.filter((_, i) => mask & (1 << i)).join(", ");
}

function LibraryItem({ item, today }: { item: Routine; today: RoutineDay }) {
  const { id, plan, period, active, revision } = item;
  const entry = today.entries.find(e => e.period === period);
  const current = entry?.id === id;
  const { run, error, pending } = useRoutineAction();
  const target = { id, revision };
  const edit = "/routines/edit?id=" + id;
  const finished = current && pendingSteps(entry).length === 0;
  const minutes = stepMinutes(plan.steps);
  const times = stepTimes(plan.steps, plan.time);
  return <article aria-label={plan.title} className="min-w-0 space-y-3 py-4" aria-busy={pending}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 flex-[1_1_18rem] items-start gap-3">
        <RoutineSymbol plan={plan} />
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="break-words text-base font-semibold">{plan.title}</h3>
            {active && <span className="inline-flex items-center gap-1 rounded-md bg-chart-2/10 px-2 py-0.5 text-xs font-medium text-chart-2"><Check className="size-3.5" />Aktivna</span>}
            {current && (entry.custom || !active) && <span className="text-xs font-medium text-primary">Izabrana za danas</span>}
          </div>
          <p className="text-sm text-muted-foreground">{weekdays(plan.days)}{plan.time && " u " + plan.time}{minutes > 0 && ` · ${minutes} min`}</p>
          <RoutinePurpose purpose={plan.purpose} />
          <details className="group text-sm">
            <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
              Koraci ({plan.steps.length}) <ChevronDown className="size-3.5 group-open:rotate-180" />
            </summary>
            <ol className="ml-4 list-decimal space-y-1 py-1">{plan.steps.map(s => <li key={s.id} className="break-words">
              {times.has(s.id) && <span className="mr-2 inline-block font-medium tabular-nums text-primary sm:min-w-24">{times.get(s.id)}</span>}
              {s.title}{s.kind === "habit" && <span className="text-xs text-primary"> · navika</span>}
              <span className="text-muted-foreground">{s.minutes !== null && <span className="whitespace-nowrap"> · {s.minutes} min</span>}{s.optional && " · opciono"}</span>
            </li>)}</ol>
          </details>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {!active && <Button disabled={pending} size="sm" variant="outline" className="min-h-11" onClick={() =>
          run({ action: "activate", ...target }, entry?.runRevision ? "Aktivirana. Današnji izbor ostaje dok ga ne promeniš." : "Rutina je aktivna.")}>Postavi kao aktivnu</Button>}
        {current ? <Button asChild variant={active ? "default" : "ghost"} size="sm" className="min-h-11">
          <Link href={routineGuideHref(id)}>{finished ? "Pregled dana" : entry.startedAt ? "Nastavi" : "Otvori vodič"}</Link>
        </Button> : <Button size="sm" variant="ghost" className="min-h-11" disabled={pending} onClick={() =>
          run({ action: "choose", ...target, day: today.day }, "Izabrana je samo za danas.")}>Samo danas</Button>}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-lg" disabled={pending} aria-label={`Opcije za ${plan.title}`}><Ellipsis /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-60 [&_[role=menuitem]]:min-h-11">
            {current && <DropdownMenuItem asChild><Link href={edit + "&mode=today"}><ListOrdered />Promeni samo za danas</Link></DropdownMenuItem>}
            <DropdownMenuItem asChild><Link href={edit}><Pencil />Izmeni rutinu</Link></DropdownMenuItem>
            <DropdownMenuItem asChild><Link href={edit + "&mode=copy"}><Copy />Dupliraj rutinu</Link></DropdownMenuItem>
            {active && <DropdownMenuItem onSelect={() => run({ action: "deactivate", ...target }, "Rutina je isključena.")}><Power />Isključi rutinu</DropdownMenuItem>}
            <DropdownMenuItem onSelect={() => run({ action: "archive", ...target }, "Rutina je premeštena u arhivu.")}><Archive />Arhiviraj</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </article>;
}

export function RoutineLibrary({ templates, today }: { templates: Routine[]; today: RoutineDay }) {
  const archived = templates.filter(t => t.archived);
  const items = templates.filter(t => !t.archived);
  const sorted = items.slice().sort((a,b) => scheduledTime(a.plan, a.period).localeCompare(scheduledTime(b.plan, b.period)));
  const periods = [...new Set(sorted.map(t => t.period))];
  const { run, pending, error } = useRoutineAction();
  return <>
    {periods.length ? <p className="max-w-2xl text-sm text-muted-foreground">
      Aktivna rutina se prikazuje na ekranu <Link className="font-medium text-primary underline" href="/">Danas</Link> izabranim danima.
      Izbor „Samo danas“ važi do ponoći i čuva napredak svake verzije.
    </p> : <div className="mx-auto max-w-lg space-y-3 py-12 text-center">
      <ListOrdered aria-hidden className="mx-auto size-9 text-primary" />
      <h2 className="text-xl font-semibold">Od čega počinješ dan?</h2>
      <p className="text-sm text-muted-foreground">Poveži nekoliko koraka u rutinu. Za isti deo dana možeš napraviti i kraću verziju.</p>
      <Button asChild size="lg"><Link href="/routines/edit"><Plus />Dodaj prvu rutinu</Link></Button>
    </div>}
    {periods.map(period => {
      const entries = items.filter(r => r.period === period).sort((a,b) => Number(b.active) - Number(a.active));
      return <section aria-label={period} key={period}>
        <div className="flex items-center justify-between gap-2 border-b">
          <h2 className="min-w-0 break-words font-serif text-2xl font-semibold dark:font-sans dark:text-xl">{period}</h2>
          <Button asChild variant="ghost" className="min-h-11 text-primary" size="sm"><Link href={"/routines/edit?period=" + encodeURIComponent(period)}><Plus />Dodaj varijantu</Link></Button>
        </div>
        <div className="divide-y divide-border/60">{entries.map(item => <LibraryItem key={item.id} item={item} today={today} />)}</div>
      </section>;
    })}
    {archived.length > 0 && <details className="border-t pt-3">
      <summary className="cursor-pointer py-2 text-sm font-medium">Arhiva ({archived.length})</summary>
      {archived.map(r => <div className="flex items-center justify-between gap-2 py-1 text-sm" key={r.id}>
        <span className="break-words">{r.period} · {r.plan.title}</span>
        <Button variant="ghost" disabled={pending} onClick={() => run({ action: "restore", id: r.id, revision: r.revision }, "Rutina je vraćena.")}><Undo2 />Vrati</Button>
      </div>)}
      {error && <p role="alert">{error}</p>}
    </details>}
  </>;
}
