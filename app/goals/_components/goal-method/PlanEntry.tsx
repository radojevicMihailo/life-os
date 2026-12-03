"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { Check, Pencil, Plus } from "lucide-react";
import type { GoalMethodEntry } from "@/db/schema/goal-method";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { savePlanEntry } from "./actions";

type EntryFields = Pick<GoalMethodEntry, "title" | "plannedDate" | "completed">;

const displayDate = new Intl.DateTimeFormat("sr-Latn-RS", { day: "numeric", month: "short", timeZone: "UTC" });

export function PlanEntry({
  year,
  slot,
  name,
  period,
  isHabit,
  entry,
}: {
  year: number;
  slot: number;
  name: string;
  period?: string;
  isHabit: boolean;
  entry?: EntryFields;
}) {
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const actionLabel = `${entry ? "Izmeni" : "Dodaj"} ${name}`;
  const completedLabel = isHabit ? "Usvojena" : "Završeno";

  function save(fields: EntryFields | null) {
    if (pending) return;
    setError("");
    startTransition(async () => {
      try {
        const result = await savePlanEntry({ year, slot, entry: fields });
        if (result.ok) setOpen(false);
        else setError(result.error);
      } catch {
        setError("Izmena nije sačuvana. Pokušaj ponovo.");
      }
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    save({
      title: String(data.get("title") ?? ""),
      plannedDate: data.get("plannedDate")?.toString() || null,
      completed: data.has("completed"),
    });
  }

  return (
    <li className="flex min-h-14 min-w-0 items-center justify-between gap-3 rounded-xl border border-border bg-background px-3 py-1.5">
      {period || entry ? (
        <div className="min-w-0">
          {period && <p className={entry ? "text-xs text-muted-foreground" : "text-sm font-medium"}>{period}</p>}
          {entry && (
            <>
              <p className="text-sm font-medium wrap-anywhere">{entry.title}</p>
              <div className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                {entry.plannedDate && (
                  <time dateTime={entry.plannedDate}>{displayDate.format(new Date(entry.plannedDate))}</time>
                )}
                {entry.completed && <span className="inline-flex items-center gap-1"><Check className="size-3.5" aria-hidden="true" />{completedLabel}</span>}
              </div>
            </>
          )}
        </div>
      ) : null}
      <Dialog open={open} onOpenChange={(nextOpen) => {
        if (!pending) {
          setError("");
          setOpen(nextOpen);
        }
      }}>
        <DialogTrigger asChild>
          <Button variant="ghost" size="sm" className="min-h-11" aria-label={actionLabel}>
            {entry ? <Pencil aria-hidden="true" /> : <Plus aria-hidden="true" />}
            {entry ? "Izmeni" : period ? "Dodaj" : "Dodaj Misogi"}
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{actionLabel}</DialogTitle>
            <DialogDescription>Plan za {year}. godinu</DialogDescription>
          </DialogHeader>
          <form id={formId} onSubmit={submit}>
            <fieldset className="space-y-4" disabled={pending}>
              <label className="grid gap-1.5">
                Naziv
                <Input name="title" defaultValue={entry?.title} required maxLength={500} />
              </label>
              {!isHabit && (
                <label className="grid gap-1.5">
                  Datum (opciono)
                  <Input type="date" name="plannedDate" min={`${year}-01-01`} max={`${year}-12-31`} defaultValue={entry?.plannedDate ?? ""} />
                </label>
              )}
              <label className="flex min-h-9 items-center gap-2">
                <input type="checkbox" name="completed" defaultChecked={entry?.completed} className="size-4 accent-primary" />
                {completedLabel}
              </label>
            </fieldset>
            {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
          </form>
          <DialogFooter>
            {entry && (
              <Button variant="destructive" type="button" disabled={pending} onClick={() => save(null)}>
                Ukloni unos
              </Button>
            )}
            <Button type="submit" form={formId} disabled={pending}>{pending ? "Čuvanje…" : "Sačuvaj"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </li>
  );
}
