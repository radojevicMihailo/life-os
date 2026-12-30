"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Habit, HabitStatus } from "@/db/schema/habits";
import { habitStatus } from "@/lib/habits/status";
import { createHabit } from "../_actions/habits";
import { HabitManageRow } from "./HabitManageRow";
import { HabitStatusSelect } from "./HabitStatusSelect";

const filters = { all: "Sve", active: "Aktivne", paused: "Pauzirane", completed: "Završene", scheduled: "Zakazane" };
type Filter = keyof typeof filters;

export function HabitList({ habits, today }: { habits: Habit[]; today: string }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<HabitStatus>("paused");
  const [title, setTitle] = useState("");
  const [pending, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const current = habits.filter(h => !h.archivedAt);
  const archived = habits.filter(h => h.archivedAt);
  const counts = { all: current.length, active: 0, paused: 0, completed: 0, scheduled: 0 };
  for (const h of current) counts[habitStatus(h, today)]++;
  const search = query.trim().toLocaleLowerCase("sr-Latn");
  const visible = current.filter(h => (filter === "all" || habitStatus(h, today) === filter)
    && h.title.toLocaleLowerCase("sr-Latn").includes(search));

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || pending) return;
    startTransition(async () => {
      try {
        const result = await createHabit({
          title, status, kind: "binary", targetCount: 1, cadence: "daily",
          weeklyTarget: 0, weekdays: 127, startDate: today,
        });
        if (!result.ok) { toast.error(result.error); return; }
        setTitle("");
        setQuery("");
        if (filter !== status) setFilter("all");
        input.current?.focus();
        toast.success("Navika je dodata.");
      } catch {
        toast.error("Dodavanje nije potvrđeno. Proveri vezu i pokušaj ponovo.");
      }
    });
  }

  function rows(items: Habit[]) {
    return <ul className="divide-y rounded-2xl border bg-card">
      {items.map(h => <HabitManageRow key={h.id} habit={h} today={today} />)}
    </ul>;
  }

  return <>
    <form className="space-y-2 rounded-2xl bg-secondary p-4" onSubmit={add}>
      <label htmlFor="quick-habit" className="block font-medium">Brzo dodavanje</label>
      <div className="flex flex-wrap gap-2">
        <Input ref={input} id="quick-habit" className="h-11 w-full bg-background sm:w-auto sm:flex-1"
          placeholder="Naziv navike" maxLength={500} required readOnly={pending}
          value={title} onChange={event => setTitle(event.target.value)} />
        <HabitStatusSelect label="Početni status" value={status} onChange={setStatus} disabled={pending} />
        <Button className="min-h-11 flex-1 sm:flex-none" type="submit" disabled={pending || !title.trim()}>
          <Plus />Dodaj
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">Za promenu dnevnog rasporeda ili cilja izaberi naziv navike na spisku.</p>
    </form>

    <section className="space-y-3" aria-label="Spisak navika">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-0.5 sm:gap-1">
          {(Object.keys(filters) as Filter[]).map(key => key === "scheduled" && !counts.scheduled && filter !== key ? null :
            <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
              className="min-h-11 rounded-lg px-1.5 text-xs font-medium text-muted-foreground hover:bg-secondary aria-pressed:bg-primary aria-pressed:text-primary-foreground sm:px-2.5 sm:text-sm">
              {filters[key]} <span className="tabular-nums">{counts[key]}</span>
            </button>)}
        </div>
        <div className="relative w-full sm:w-52">
          <Search aria-hidden className="absolute top-3 left-3 size-4 text-muted-foreground" />
          <Input type="search" aria-label="Pretraži navike" placeholder="Pretraži navike" className="pl-9"
            value={query} onChange={e => setQuery(e.target.value)} />
        </div>
      </div>
      {visible.length ? rows(visible) : <p className="py-6 text-center text-muted-foreground">
        {current.length ? "Nema navika za ovaj izbor." : "Dodaj prvu naviku iznad."}
      </p>}
    </section>
    {archived.length > 0 && <details className="border-t">
      <summary className="cursor-pointer py-4 font-medium text-muted-foreground">Arhivirane navike ({archived.length})</summary>
      {rows(archived)}
    </details>}
  </>;
}
