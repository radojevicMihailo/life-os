"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronLeft, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { WEEKDAY_LABELS } from "@/lib/habits/schedule";
import {
  blankStep, colors, icons, normalizePeriod, periodSuggestions, entryRef, purposeMaxLength, stepMinutes, stepTimes,
  type RoutineDay, type DayEntry, type Catalog, type RoutinePlan, type Step,
} from "@/lib/routines/model";
import { symbols, tones } from "./appearance";
import { StepEditor } from "./step-editor";
import { useRoutineAction } from "./use-routine-action";

const pick = "grid size-11 shrink-0 place-items-center rounded-lg border border-transparent hover:bg-secondary aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-primary";

export function RoutineEditor({ initial, initialPeriod, daily, catalog, choices, target, copy }: {
  initial: RoutinePlan; initialPeriod: string; daily?: DayEntry; catalog: Catalog;
  choices: RoutineDay["choices"]; target: { id: string; revision: number; active: boolean } | null; copy: boolean;
}) {
  const [plan, setPlan] = useState(initial);
  const [period, setPeriod] = useState(initialPeriod);
  const [makeActive, setMakeActive] = useState<boolean | undefined>(copy ? false : target?.active);
  const other = choices.find(c => c.period === normalizePeriod(period) && c.active && c.id !== target?.id);
  const active = makeActive ?? !other;
  const [timed, setTimed] = useState(!!initial.time);
  const { pending, error, run } = useRoutineAction();
  const router = useRouter();
  const back = daily ? "/?routine=" + daily.id : "/routines";
  const heading = daily ? "Promeni samo za danas" : copy ? "Dupliraj rutinu" : target ? "Izmeni rutinu" : "Nova rutina";
  const locked = new Set(daily?.results.map(r => r.id));
  const finished = plan.steps.filter(s => locked.has(s.id));
  const editable = plan.steps.filter(s => !locked.has(s.id));
  const minutes = stepMinutes(editable);
  const start = daily?.startedAt ?? plan.time;
  const times = stepTimes(plan.steps, start, daily?.results);
  const update = (patch: Partial<RoutinePlan>) => setPlan(p => ({ ...p, ...patch }));
  const setSteps = (steps: Step[]) => update({ steps: [...finished, ...steps] });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (daily) {
      const schedule = daily.startedAt ? undefined : { time: plan.time, remind: plan.remind };
      run({ action: "today", ...entryRef(daily), steps: plan.steps, purpose: plan.purpose, schedule },
        "Izmene važe samo danas.", () => router.push(back));
    } else {
      run({ action: "save", period, active, plan, target: target && { id: target.id, revision: target.revision } },
        "Rutina je sačuvana.", () => router.push(back));
    }
  }

  return <form className="mx-auto max-w-3xl space-y-6 pb-8 text-sm" onSubmit={submit}>
    <header>
      <Link href={back} className="inline-flex min-h-10 items-center gap-1 text-muted-foreground hover:underline"><ChevronLeft className="size-4" />{daily ? "Danas" : "Rutine"}</Link>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">{heading}</h1>
      {daily && <p className="mt-2 break-words text-muted-foreground">{daily.period} · {plan.title}. Sačuvana rutina ostaje ista.</p>}
      {target && !daily && <p className="mt-2 text-muted-foreground">Ovo menja sačuvanu rutinu. Započeta i posebno izabrana dnevna verzija ostaju iste.</p>}
    </header>
    <fieldset disabled={pending} className="min-w-0 space-y-6">
      <section className="space-y-4">
        {!daily && <div className="grid gap-4 sm:grid-cols-[3fr_2fr]">
          <label className="min-w-0 space-y-1.5 font-medium">Naziv rutine
            <Input value={plan.title} onChange={e => update({ title: e.target.value })} placeholder="Npr. Lagano jutro" required maxLength={100} />
          </label>
          <label className="min-w-0 space-y-1.5 font-medium">Deo dana
            <Input list="routine-periods" value={period} onChange={e => setPeriod(e.target.value)} required maxLength={60} placeholder="Izaberi ili upiši" />
            <datalist id="routine-periods">{[...new Set([...periodSuggestions, ...choices.map(c => c.period)])].map(p => <option key={p} value={p} />)}</datalist>
            <span className="block text-xs font-normal text-muted-foreground">Izaberi postojeći ili upiši novi.</span>
          </label>
        </div>}
        <div className="space-y-1.5">
          <div className="flex items-baseline gap-2">
            <label htmlFor="routine-purpose" className="font-medium">Svrha rutine</label>
            <span className="text-xs text-muted-foreground">Opciono</span>
          </div>
          <Textarea id="routine-purpose" className="min-h-20 max-h-72" maxLength={purposeMaxLength}
            value={plan.purpose ?? ""} onChange={e => update({ purpose: e.target.value })}
            placeholder="Šta želim da postignem ovom rutinom? Zašto mi je to važno?" />
        </div>
      </section>
      {!daily && <section className="space-y-5">
        <div className="flex flex-wrap gap-x-8 gap-y-4">
          <fieldset className="min-w-0"><legend className="mb-1 font-medium">Ikonica</legend>
            <div className="flex flex-wrap">{icons.map(key => {
              const [Icon, label] = symbols[key];
              return <button type="button" key={key} className={pick} aria-label={label} aria-pressed={plan.icon === key} onClick={() => update({ icon: key })}>
                <Icon className="size-5" style={{ color: plan.icon === key ? tones[plan.color][0] : undefined }} />
              </button>;
            })}</div>
          </fieldset>
          <fieldset className="min-w-0"><legend className="mb-1 font-medium">Boja</legend>
            <div className="flex flex-wrap">{colors.map(key => <button key={key} type="button" className={pick} aria-label={tones[key][1]} aria-pressed={plan.color === key} onClick={() => update({ color: key })}>
              <span className="size-5 rounded-full" style={{ background: tones[key][0] }} />
            </button>)}</div>
          </fieldset>
        </div>
        <fieldset className="min-w-0"><legend className="mb-2 font-medium">Dani u nedelji</legend>
          <div className="flex flex-wrap gap-1">{WEEKDAY_LABELS.map((day, i) =>
            <button key={day} type="button" aria-pressed={!!(plan.days & (1 << i))} onClick={() => update({ days: plan.days ^ (1 << i) })}
              className="min-h-11 min-w-11 rounded-lg border px-2 text-sm aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground">{day}</button>
          )}</div>
        </fieldset>
        <div className="rounded-xl bg-secondary px-4 py-3">
          <label className="flex min-h-10 items-center gap-2 font-medium">
            <input type="checkbox" className="size-4 accent-primary" checked={active} onChange={e => setMakeActive(e.target.checked)} />Postavi kao aktivnu
          </label>
          <p className="break-words text-xs text-muted-foreground">{other && active ? `Zameniće rutinu „${other.title}“ za ovaj deo dana.` : "Za svaki deo dana možeš da imaš jednu aktivnu rutinu."}</p>
        </div>
      </section>}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-xl font-semibold">{daily ? "Preostali koraci" : "Koraci"}</h2>
          {minutes > 0 && <span className="text-muted-foreground tabular-nums">{minutes} min</span>}
        </div>
        {!daily?.startedAt && <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" className="size-4 accent-primary" checked={timed} onChange={e => {
              setTimed(e.target.checked);
              update({ time: e.target.checked ? initial.time || "08:00" : "", remind: false });
            }} />Odredi vreme početka
          </label>
          {timed && <Input type="time" aria-label="Vreme početka" className="w-auto" value={plan.time} onChange={e => update({ time: e.target.value, remind: !!e.target.value && plan.remind })} />}
          {plan.time && <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-4 accent-primary" checked={plan.remind} onChange={e => update({ remind: e.target.checked })} />Podseti me 10 min ranije</label>}
        </div>}
        <p id="routine-duration-hint" className="text-sm text-muted-foreground">
          {start ? "Za okvirnu satnicu sabiraju se samo upisani minuti." : "Trajanje je opciono. Za satnicu koraka odredi vreme početka rutine."}
        </p>
        {finished.length > 0 && <p className="text-sm text-muted-foreground">Već zabeleženi koraci ostaju u istoriji ({finished.length}).</p>}
        {editable.map((step, index) => <StepEditor key={step.id} step={step} time={times.get(step.id)} index={index} count={editable.length} catalog={catalog}
          patch={change => setSteps(editable.map(s => s.id === step.id ? { ...s, ...change } : s))}
          remove={() => setSteps(editable.filter(s => s.id !== step.id))}
          move={offset => {
            const next = [...editable];
            next.splice(index, 1);
            next.splice(index + offset, 0, step);
            setSteps(next);
          }} />)}
        <Button type="button" size="lg" variant="outline" className="w-full border-dashed" disabled={plan.steps.length >= 200}
          onClick={() => setSteps([...editable, blankStep(crypto.randomUUID())])}>
          <Plus />Dodaj korak
        </Button>
        <p className="text-xs text-muted-foreground">Ako žuriš, vodič ti može ponuditi samo obavezne korake.</p>
      </section>
    </fieldset>
    <footer className="space-y-3 border-t pt-4">
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="lg" disabled={pending}>{!pending && <Check />}{pending ? "Čuvam…" : daily ? "Sačuvaj samo za danas" : copy ? "Sačuvaj kopiju" : "Sačuvaj rutinu"}</Button>
        <Button asChild size="lg" variant="ghost"><Link href={back}>Otkaži</Link></Button>
      </div>
    </footer>
  </form>;
}
