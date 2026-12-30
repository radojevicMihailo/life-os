"use client";

import type { ReactElement } from "react";
import { ArrowDown, ArrowUp, Link2, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { habitTargetLabel, linkHabit, linkLabels, maxStepMinutes, type Catalog, type HabitOption, type Step, type StepResult } from "@/lib/routines/model";

export function HabitPicker({ habits, onSelect, children }: {
  habits: HabitOption[]; onSelect: (habit: HabitOption) => void; children: ReactElement;
}) {
  return <DropdownMenu>
    <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
    <DropdownMenuContent className="w-80 max-w-[calc(100vw-2rem)]" collisionPadding={16}>
      <DropdownMenuLabel>{habits.length ? "Izaberi naviku" : "Prvo dodaj aktivnu naviku u odeljku Navike."}</DropdownMenuLabel>
      {habits.map(h => <DropdownMenuItem key={h.id} className="min-h-11 justify-between gap-3 px-2" onSelect={() => onSelect(h)}>
        <span className="min-w-0 break-words">{h.name}</span>
        {h.kind === "count" && <span className="max-w-[45%] shrink-0 break-words text-xs text-muted-foreground">Cilj · {habitTargetLabel(h)}</span>}
      </DropdownMenuItem>)}
    </DropdownMenuContent>
  </DropdownMenu>;
}

function habitHint(step: Step, habit?: HabitOption) {
  if (step.ref && !habit) return "Navika nije aktivna. Izaberi drugu ili promeni vrstu koraka.";
  if (habit?.kind !== "count") return "Završetak koraka označava naviku kao urađenu za danas.";
  const goal = `Dnevni cilj u Navikama je ${habitTargetLabel(habit)}.`;
  return step.habitMode === "target" ? goal + " Ako je već dostignut, broj ostaje isti." : goal;
}

export function StepEditor({ step, time, status, index, count, patch, move, remove, catalog }: {
  step: Step; time?: string; status?: StepResult["status"]; index: number; count: number; catalog: Catalog;
  patch: (change: Partial<Step>) => void; move: (offset: number) => void; remove: () => void;
}) {
  const number = index + 1;
  const options = step.kind === "plain" || step.kind === "focus" ? null : catalog[step.kind];
  const habit = step.kind === "habit" ? catalog.habit.find(h => h.id === step.ref) : undefined;
  const prompt = step.kind === "habit" ? "Izaberi naviku" : "Izaberi iz liste";
  return <fieldset className="min-w-0 space-y-3 rounded-xl border bg-card p-3.5 sm:p-4">
    <legend className="sr-only">Korak {number}</legend>
    <div className="flex items-center justify-between gap-2">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-xs font-semibold uppercase tracking-wider text-primary">Korak {number}</span>
        {time && <span className="text-sm font-medium tabular-nums">{time}</span>}
        {status && <span className="text-xs font-medium text-muted-foreground">{status === "done" ? "Urađeno" : "Preskočeno"}</span>}
      </div>
      <div className="flex">
        <Button type="button" size="icon-lg" variant="ghost" aria-label={`Pomeri korak ${number} gore`} disabled={!index} onClick={() => move(-1)}><ArrowUp /></Button>
        <Button type="button" size="icon-lg" variant="ghost" aria-label={`Pomeri korak ${number} dole`} disabled={number === count} onClick={() => move(1)}><ArrowDown /></Button>
        <Button type="button" size="icon-lg" variant="ghost" aria-label={`Ukloni korak ${number}`} onClick={remove}><Trash2 /></Button>
      </div>
    </div>
    <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-3">
      <label className="space-y-1">Naziv koraka
        <Input required placeholder="Npr. Istezanje" maxLength={200} value={step.title} onChange={e => patch({ title: e.target.value })} />
      </label>
      <label className="space-y-1">Minuta
        <Input type="number" inputMode="numeric" min={1} max={maxStepMinutes} placeholder="—" aria-describedby="routine-duration-hint" value={step.minutes ?? ""}
          onChange={e => patch({ minutes: e.target.value === "" ? null : e.target.valueAsNumber })} />
      </label>
    </div>
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <select className="min-w-0 max-w-full" aria-label={`Vrsta koraka ${number}`} value={step.kind}
        onChange={e => patch({ kind: e.target.value as Step["kind"], ref: null, habitMode: undefined })}>
        {Object.entries(linkLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
      {step.kind === "plain" && catalog.habit.length > 0 && <HabitPicker habits={catalog.habit} onSelect={h => patch(linkHabit(step, h))}>
        <Button type="button" size="sm" variant="ghost" className="min-h-11 px-1 text-primary"><Link2 />Poveži naviku</Button>
      </HabitPicker>}
      <label className="flex min-h-11 cursor-pointer items-center gap-2">
        <input type="checkbox" className="size-4 accent-primary" checked={step.optional} onChange={e => patch({ optional: e.target.checked })} />Opcioni korak
      </label>
    </div>
    {options && <select className="block w-full min-w-0" aria-label={`Poveži korak ${number}`} required value={step.ref ?? ""} onChange={e => {
      if (step.kind === "habit") {
        const selected = catalog.habit.find(h => h.id === e.target.value);
        if (selected) patch(linkHabit(step, selected, habit));
        return;
      }
      const match = options.find(o => o.id === e.target.value);
      if (match) patch({ ref: match.id, title: step.title || match.name.slice(0, 200) });
    }}>
      <option value="" disabled>{options.length ? prompt : "Nema dostupnih stavki"}</option>
      {step.ref && !options.some(o => o.id === step.ref) && <option value={step.ref}>Veza više nije dostupna</option>}
      {options.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
    </select>}
    {habit?.kind === "count" && <label className="block space-y-1">
      <span>Kad završiš korak</span>
      <select className="block w-full min-w-0" value={step.habitMode ?? "increment"}
        onChange={e => patch({ habitMode: e.target.value as Step["habitMode"] })}>
        <option value="target">Ispuni dnevni cilj</option>
        <option value="increment">Dodaj jedno ponavljanje</option>
      </select>
    </label>}
    {step.kind !== "plain" && <p className="break-words text-xs text-muted-foreground">{{
      habit: habitHint(step, habit),
      task: "Završetak zatvara zadatak ili beleži jedno ponavljanje.",
      workout: "Otvori plan i upiši stvarne rezultate u Aktivnostima.",
      meal: "Završetak upisuje jedan obrok iz šablona u današnju ishranu.",
      focus: step.minutes === null
        ? "Ako pokreneš Pomodoro, koristiće tvoje uobičajeno trajanje rada."
        : "Pokreni Pomodoro za ovaj korak direktno iz vodiča.",
    }[step.kind]}</p>}
  </fieldset>;
}
