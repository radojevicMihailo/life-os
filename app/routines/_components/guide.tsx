"use client";

import { Suspense, use, useEffect, useId, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, CalendarClock, Check, ChevronDown, CircleCheck, Clock3, Dumbbell, ListOrdered, Pencil, Play, RotateCcw, Timer, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { belgradeClock, belgradeDayBounds, belgradeDayKey } from "@/lib/day";
import { entryRef, pendingSteps, stepActionKey, stepMinutes, stepTimes, type DayEntry, type RoutineDay, type Step } from "@/lib/routines/model";
import { usePomodoro } from "@/lib/pomodoro/context";
import { RoutinePurpose, RoutineSymbol, tones } from "./appearance";
import { useRoutineAction } from "./use-routine-action";

type Appointment = Promise<{ title: string; startsAt: number; endsAt?: number; now: number } | null>;

const completionLabels: Partial<Record<Step["kind"], string>> = {
  meal: "Gotovo i upiši obrok",
  habit: "Gotovo i upiši naviku",
  task: "Završi zadatak",
};

function TimeAvailable({ appointment, minutes, requiredMinutes }: {
  appointment: Appointment; minutes: number; requiredMinutes: number | null;
}) {
  const item = use(appointment);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!item) return;
    const id = window.setInterval(() => setTick(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [item]);
  if (!item) return null;
  const now = Math.max(tick, item.now);
  if ((item.endsAt ?? item.startsAt + 60_000) <= now) return null;
  const available = Math.ceil((item.startsAt - now) / 60000);
  const shortFits = requiredMinutes !== null && requiredMinutes <= available;
  return <p className="flex items-start gap-2 text-sm text-muted-foreground">
    <CalendarClock className="mt-0.5 size-4 shrink-0" />
    <span className="break-words">{available <= 0 ? "U toku je " : `Za ${available} min počinje `}„{item.title}“.
      {available > 0 && minutes > available && (shortFits ? " Imaš vremena za obavezne korake." : " Nemaš vremena za celu rutinu pre termina.")}</span>
  </p>;
}

function RoutineSteps({ entry, times, pending, undo }: {
  entry: DayEntry; times: Map<string, string>; pending: boolean; undo: (stepId: string) => void;
}) {
  return <details className="group min-w-0 open:w-full">
    <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-medium hover:text-primary [&::-webkit-details-marker]:hidden">
      <ListOrdered className="size-4" /> Svi koraci <ChevronDown className="size-3.5 group-open:rotate-180" />
    </summary>
    <ol className="divide-y divide-border/50 pb-2 text-sm">{entry.plan.steps.map((s, i) => {
      const result = entry.results.find(r => r.id === s.id);
      const status = result ? (result.status === "done" ? "Urađeno" : "Preskočeno") : null;
      return <li key={s.id} className="flex items-baseline gap-2 py-2">
        <span className="w-5 shrink-0 text-muted-foreground">{i+1}.</span>
        <span className="min-w-0 flex-1 break-words">
          {times.size > 0 && <span className="mr-2 block font-medium tabular-nums text-primary sm:inline-block sm:min-w-24">{times.get(s.id)}</span>}
          {s.title}{s.optional && <span className="text-xs text-muted-foreground"> · opciono</span>}
          {status && <span className="block text-xs text-muted-foreground sm:ml-2 sm:inline">{status}</span>}
        </span>
        {result ? <Button size="sm" variant="ghost" className="min-h-11 gap-1 text-primary" aria-label={`Vrati korak ${s.title}`}
          disabled={pending} onClick={() => undo(s.id)}><Undo2 />Vrati</Button>
          : s.minutes !== null && <span className="shrink-0 text-muted-foreground">{s.minutes} min</span>}
      </li>;
    })}</ol>
  </details>;
}

function CurrentRoutine({ entry, today, appointment, select }: {
  entry: DayEntry; today: RoutineDay; appointment: Appointment; select: (id: string) => void;
}) {
  const { error, pending, run } = useRoutineAction();
  const { plan, startedAt, results, period } = entry;
  const started = !!startedAt;
  const startId = useId();
  const [startTime, setStartTime] = useState("");
  const times = stepTimes(plan.steps, startedAt ?? (startTime || plan.time), results);
  const steps = pendingSteps(entry);
  const [step, next] = steps;
  const done = results.filter(r => r.status === "done").length;
  const minutes = stepMinutes(steps);
  const required = steps.filter(s => !s.optional);
  const essential = stepMinutes(required);
  const short = required.length > 0 && required.length < steps.length;
  const choices = today.choices.filter(c => c.period === period);
  const other = today.entries.find(e => e.period !== period && pendingSteps(e).length);
  const current = entryRef(entry);
  const color = tones[plan.color][0];
  const timer = usePomodoro();
  const focusKey = entry.day + "/" + entry.id + "/" + step?.id;
  const focusing = timer.state.routineFocus?.key === focusKey;
  const progress = results.length / plan.steps.length * 100;
  const working = started && !!step;
  const recorded = step && plan.recordedLinks?.includes(stepActionKey(step));

  function record(action: "done" | "skip" | "later") {
    run({ ...current, action, stepId: step.id }, action === "later" ? "Korak je pomeren na kraj." : undefined, () => {
      if (focusing) timer.reset();
    });
  }

  function restart() {
    if (!window.confirm("Krenuti ispočetka? Brišu se vreme početka i sve oznake za danas. Današnji koraci, upisane navike, zadaci i obroci ostaju sačuvani.")) return;
    run({ ...current, action: "restart" }, "Rutina je spremna za novi početak.", () => {
      if (timer.state.routineFocus?.key.startsWith(entry.day + "/" + entry.id + "/")) timer.reset();
      setStartTime("");
    });
  }

  function undo(stepId: string) {
    run({ ...current, action: "undo", stepId }, "Korak je vraćen među nezavršene.");
  }

  return <div className="space-y-4" aria-busy={pending}>
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <RoutineSymbol plan={plan} />
        <div className="min-w-0 break-words">
          <p className="text-sm font-semibold" style={{ color }}>{period}{entry.custom && " · Samo danas"}
            {startedAt ? " · Početak " + belgradeClock.format(startedAt) : plan.time && " · Plan " + plan.time}
          </p>
          {started && <p className="text-sm text-muted-foreground">{plan.title}</p>}
        </div>
      </div>
      <Link href="/routines" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary hover:underline">Rutine <ArrowRight className="size-4" /></Link>
    </div>
    <div aria-live="polite" className="space-y-2">
      <h2 className="break-words font-serif text-3xl font-semibold tracking-tight sm:text-4xl dark:font-sans dark:text-2xl">
        {!step ? "Kraj rutine" : working ? step.title : plan.title}
      </h2>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
        {!step ? <span>Urađeno {done} od {plan.steps.length} · Preskočeno {results.length - done}</span> : working ? <>
          {times.has(step.id) && <span className="inline-flex items-center gap-1.5 font-medium tabular-nums text-foreground"><Clock3 className="size-4" />{times.get(step.id)}</span>}
          {step.minutes !== null && <span>{step.minutes} min</span>}
          {step.optional && <span>Opciono</span>}
          <span>Korak {plan.steps.indexOf(step) + 1} od {plan.steps.length}{minutes > 0 && ` · Još ${minutes} min`}</span>
        </> : <>
          <span className="break-words">{minutes > 0 && `${minutes} min · `}Prvo na redu je {step.title}</span>
          {times.has(step.id) && <span className="inline-flex items-center gap-1.5 tabular-nums"><Clock3 className="size-4" />{times.get(step.id)}</span>}
        </>}
      </div>
      {started && <div className="h-1 overflow-hidden rounded-full bg-foreground/10" aria-hidden>
        <div className="h-full rounded-full transition-all" style={{ backgroundColor: color, width: progress + "%" }} />
      </div>}
    </div>
    <RoutinePurpose purpose={plan.purpose} expanded={!started} />
    {step && <Suspense fallback={null}>
      <TimeAvailable appointment={appointment} minutes={minutes}
        requiredMinutes={short && required.every(s => s.minutes !== null) ? essential : null} />
    </Suspense>}
    {working && step.kind === "workout" && <Button asChild variant="outline" size="lg"><Link href={"/activities/new?source=plan:" + step.ref}><Dumbbell />Zabeleži trening</Link></Button>}
    {working && step.kind === "focus" && <div className="flex flex-wrap items-center gap-2">
      {timer.state.status === "idle" ? <Button size="lg" variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal"
        onClick={() => timer.startRoutine(focusKey, step.title, step.minutes ?? timer.state.config.workMin)}>
        <Timer />Pokreni Pomodoro{step.minutes === null && ` · ${timer.state.config.workMin} min`}
      </Button>
        : focusing ? <Button size="lg" variant="outline" onClick={timer.state.status === "running" ? timer.pause : timer.resume}>
          <Timer />{timer.remainingLabel} · {timer.state.status === "running" ? "Pauziraj" : "Nastavi"}
        </Button> : <Link className="text-sm underline" href="/pomodoro">Otvori trenutni Pomodoro</Link>}
    </div>}
    {!started && step && <div className="flex flex-wrap items-center gap-3 text-sm">
      <label htmlFor={startId} className="font-medium">Stvarni početak</label>
      <div className="w-28">
        <Input id={startId} type="time" placeholder="Sada" disabled={pending} value={startTime} onChange={e => setStartTime(e.target.value)} />
      </div>
    </div>}
    {working && recorded && <p className="text-sm text-muted-foreground">
      Ovaj korak je već evidentiran. Potvrda samo vraća oznaku u rutini.
    </p>}
    <div className="flex flex-wrap items-center gap-2">
      {!step ? other && <Button variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal break-words" onClick={() => select(other.id)}>Sledi · {other.period} <ArrowRight /></Button>
        : !started ? <Button size="lg" disabled={pending} onClick={() => run({ action: "start", ...current, startTime })}><Play />Pokreni rutinu</Button>
        : <>
          <Button size="lg" className="h-auto min-h-11 max-w-full whitespace-normal" disabled={pending} onClick={() => record("done")}>
            <Check />{recorded ? "Gotovo" : completionLabels[step.kind] ?? "Gotovo"}
          </Button>
          {next && <Button className="min-h-11" variant="outline" disabled={pending} onClick={() => record("later")}>Pomeri na kraj</Button>}
          <Button className="min-h-11" variant="ghost" disabled={pending} onClick={() => record("skip")}>Preskoči</Button>
        </>}
      {short && <Button variant="outline" className="min-h-11" disabled={pending} onClick={() => {
        if (window.confirm("Preskočiti sve preostale opcione korake samo danas?")) {
          run({ action: "shorten", ...current, startTime: started ? undefined : startTime }, "Ostaju samo obavezni koraci.", () => {
            if (step.optional && focusing) timer.reset();
          });
        }
      }}>Samo obavezni{essential > 0 && ` · ${essential} min`}</Button>}
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {working && next && <p className="break-words text-sm"><span className="mr-2 text-muted-foreground">Sledi</span> {next.title}
      {times.has(next.id) && <span className="tabular-nums"> · {times.get(next.id)}</span>}{next.minutes !== null && ` · ${next.minutes} min`}
    </p>}
    {choices.length > 1 && <label className="flex min-w-0 flex-wrap items-center gap-2 border-t border-border/60 pt-3 text-sm">
        <span className="text-muted-foreground">Izaberi rutinu samo za danas</span>
        <select className="block w-full min-w-0 sm:max-w-[20rem]" disabled={pending} value={entry.id}
          onChange={event => {
            const choice = choices.find(c => c.id === event.target.value);
            if (choice) run({ action: "choose", day: today.day, id: choice.id, revision: choice.revision }, "Izbor važi samo za danas.");
          }}>
          {choices.map(c => <option key={c.id} value={c.id}>{c.title}{c.active ? " · aktivna" : ""}</option>)}
        </select>
      </label>}
    <div className="flex flex-wrap items-start justify-between gap-x-4 border-t border-border/60 pt-1">
      <RoutineSteps entry={entry} times={times} pending={pending} undo={undo} />
      {started && <button type="button" disabled={pending} onClick={restart}
        className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground hover:text-primary disabled:opacity-50">
        <RotateCcw className="size-3.5" />Kreni ispočetka
      </button>}
      <Link href={`/routines/edit?id=${entry.id}&mode=today`} className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground hover:text-primary">
        <Pencil className="size-3.5" />Promeni samo za danas
      </Link>
    </div>
  </div>;
}

function RoutineSummary({ entries, suggested }: { entries: DayEntry[]; suggested: DayEntry }) {
  const { plan, results, startedAt } = suggested;
  if (results.length === plan.steps.length) return "Završeno za danas";
  if (!startedAt && entries.length === 2) {
    return entries.map((e, i) => <span key={e.id} className="flex min-w-0 items-center gap-1">
      {i > 0 && <span aria-hidden>·</span>}
      <span className="truncate">{e.period}</span>
      {e.startedAt ? <CircleCheck aria-label="Završeno" className="size-3.5 shrink-0" /> : e.plan.time}
    </span>);
  }
  const detail = startedAt ? `${results.length}/${plan.steps.length}` : plan.time;
  return <>
    <span className="truncate">{plan.title}</span>
    {detail && <span className="shrink-0">{detail}</span>}
  </>;
}

export function RoutineGuide({ today, appointment }: { today: RoutineDay; appointment: Appointment }) {
  const router = useRouter();
  const params = useSearchParams();
  const guideId = useId();
  const requested = today.choices.find(c => c.id === params.get("routine"))?.period;
  const selected = today.entries.find(e => e.period === requested);
  const suggested = today.entries.find(e => e.period === today.suggested) ?? today.entries[0];
  function select(id?: string) {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("routine", id);
    else url.searchParams.delete("routine");
    window.history.replaceState(null, "", url);
  }

  useEffect(() => {
    const check = () => { if (belgradeDayKey(new Date()) !== today.day) router.refresh(); };
    const timeout = window.setTimeout(check, Math.max(100, belgradeDayBounds(today.day).end.getTime() - Date.now() + 100));
    window.addEventListener("focus", check);
    return () => { clearTimeout(timeout); window.removeEventListener("focus", check); };
  }, [today.day, router]);

  return <>
    <button type="button" aria-controls={guideId} aria-expanded={!!selected} onClick={() => select(selected ? undefined : suggested.id)}
      className="group flex min-h-11 w-full items-center gap-2 border-b border-border/70 text-left text-sm text-muted-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-ring">
      <ListOrdered aria-hidden className="size-4 shrink-0" />
      <span className="font-medium">Rutine</span>
      <span className="ml-auto flex min-w-0 items-center gap-1.5 text-xs tabular-nums sm:text-sm">
        {selected ? "Sakrij vodič" : <RoutineSummary entries={today.entries} suggested={suggested} />}
      </span>
      <ChevronDown aria-hidden className="size-4 shrink-0 group-aria-expanded:rotate-180" />
    </button>
    <div id={guideId} hidden={!selected}>
      {selected && <ExpandedGuide today={today} entry={selected} appointment={appointment} select={select} />}
    </div>
  </>;
}

function ExpandedGuide({ today, entry, appointment, select }: {
  today: RoutineDay; entry: DayEntry; appointment: Appointment; select: (id: string) => void;
}) {
  return <section aria-label="Vodič kroz rutine" className="mt-3 min-w-0 rounded-2xl border border-border/80 bg-secondary/55 px-4 pt-3 pb-1 sm:px-6 sm:pt-4 dark:bg-card">
    {today.entries.length > 1 && <>
      <select aria-label="Deo dana" value={entry.id} className="mb-4 block w-full min-w-0 sm:hidden" onChange={e => select(e.target.value)}>
        {today.entries.map(e => <option key={e.id} value={e.id}>{e.period}{!pendingSteps(e).length && " · završeno"}</option>)}
      </select>
      <div className="mb-4 hidden min-w-0 flex-wrap gap-1 border-b border-border/60 pb-3 sm:flex">
      {today.entries.map(e =>
        <button key={e.period} aria-pressed={e.period === entry.period} onClick={() => select(e.id)}
          className="inline-flex min-h-11 max-w-full items-center gap-1 break-words rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-accent aria-pressed:bg-primary aria-pressed:text-primary-foreground">
          {!pendingSteps(e).length && <CircleCheck className="size-4 shrink-0" />}<span className="min-w-0">{e.period}</span>
        </button>
      )}
      </div>
    </>}
    <CurrentRoutine key={entry.id} entry={entry} today={today} appointment={appointment} select={select} />
  </section>;
}
