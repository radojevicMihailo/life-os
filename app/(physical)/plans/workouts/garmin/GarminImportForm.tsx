"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FileUp } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  importConflict, maxGarminPlans, nameKey, parseGarminWorkout, type GarminImport, type PlanIdentity,
} from "@/lib/physical/garmin";
import { importGarminPlans } from "../../../_actions/workoutPlans";
import { PlannedSets } from "../../../_components/activity/PlannedSets";

type Preview = GarminImport & { selected: boolean; file: string };
type CatalogItem = { id: string; name: string };

export function GarminImportForm({ existing, catalog }: { existing: PlanIdentity[]; catalog: CatalogItem[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [rows, setRows] = useState<Preview[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [pasted, setPasted] = useState("");
  const [matches, setMatches] = useState(new Map<string, string>());
  const selected = rows.filter(row => row.selected);
  const names = [...new Set(selected.flatMap(row => row.plan.exercises.map(e => e.name)))];
  const problems = rows.map(row => {
    if (!row.selected) return null;
    if (!row.plan.name.trim()) return "Unesi naziv plana.";
    if (selected.some(other => other !== row && (nameKey(other.plan.name) === nameKey(row.plan.name) ||
        (row.plan.garminWorkoutId && row.plan.garminWorkoutId === other.plan.garminWorkoutId)))) {
      return "Plan je izabran više puta. Proveri nazive i izbor.";
    }
    return importConflict(existing, row);
  });

  function preview(files: File[]) {
    if (!files.length) return;
    setErrors([]);
    setRows([]);
    if (files.length > maxGarminPlans) {
      setErrors([`Izaberi najviše ${maxGarminPlans} fajlova odjednom.`]);
      return;
    }
    startTransition(async () => {
      const next: Preview[] = [], messages: string[] = [];
      const links = new Map<string, string>();
      for (const file of files) {
        try {
          if (file.size > 2 * 1024 * 1024) throw new Error("Fajl je veći od 2 MB.");
          const plan = parseGarminWorkout(JSON.parse(await file.text()));
          const match = existing.find(p => p.garminWorkoutId && p.garminWorkoutId === plan.garminWorkoutId);
          next.push({ file: file.name, plan, selected: !match, replaceId: match?.id });
          for (const e of plan.exercises) {
            const known = catalog.find(c => nameKey(c.name) === nameKey(e.name));
            if (known) links.set(e.name, known.id);
          }
        } catch (error) {
          const reason = error instanceof SyntaxError ? "Fajl nije ispravan JSON." :
            error instanceof Error ? error.message : "Ne mogu da otvorim fajl.";
          messages.push(`${file.name} — ${reason}`);
        }
      }
      setRows(next);
      setMatches(links);
      setErrors(messages);
      if (next.length) setPasted("");
    });
  }

  function save() {
    const requests = selected.map(({ plan, replaceId }) => ({
      replaceId,
      plan: { ...plan, exercises: plan.exercises.map(e => ({ ...e, exerciseId: matches.get(e.name) || undefined })) },
    }));
    if (new Blob([JSON.stringify(requests)]).size > 800_000) {
      setErrors(["Izabrani planovi su preveliki. Uvezi ih u manjim grupama."]);
      return;
    }
    startTransition(async () => {
      try {
        const result = await importGarminPlans(requests);
        if (!result.ok) return setErrors([result.error]);
        toast.success(result.data.ids.length === 1 ? "Plan je sačuvan." : `Broj sačuvanih planova · ${result.data.ids.length}`);
        router.push("/plans/workouts");
      } catch {
        setErrors(["Čuvanje nije potvrđeno. Proveri planove pre ponovnog uvoza."]);
      }
    });
  }

  return (
    <fieldset disabled={pending} className="min-w-0 space-y-5">
      {rows.length > 0 ? <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Pregled planova</h2>
        <Button variant="outline" size="sm" type="button" onClick={() => { setRows([]); setErrors([]); }}>
          <FileUp /> Drugi fajlovi
        </Button>
      </div> : <div className="space-y-4 rounded-2xl border bg-card p-4 sm:p-5">
        <label className="relative flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed bg-muted/30 px-3 py-6 text-center hover:bg-muted focus-within:ring-2 focus-within:ring-ring">
          <FileUp className="size-6 text-primary" />
          <span className="text-sm font-medium">Izaberi JSON fajlove</span>
          <span className="text-xs text-muted-foreground">Do {maxGarminPlans} planova, najviše 2 MB po fajlu</span>
          <input type="file" accept=".json,application/json" multiple className="absolute inset-0 size-full cursor-pointer opacity-0"
            onChange={e => { preview(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
        </label>
        <details className="text-sm">
          <summary className="cursor-pointer font-medium">Kako da izvezem plan iz Garmin Connecta?</summary>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-muted-foreground">
            <li>Na računaru možeš da koristiš nezavisni Chrome dodatak <a className="underline" target="_blank" rel="noreferrer" href="https://chromewebstore.google.com/detail/share-your-garmin-connect/kdpolhnlnkengkmfncjdbfdehglepmff">Share your Garmin Connect workout</a>.</li>
            <li>U <a className="underline" target="_blank" rel="noreferrer" href="https://connect.garmin.com/app/workouts">Garmin Connect → Workouts</a> otvori sačuvani Strength plan i klikni na Download.</li>
            <li>Ovde izaberi preuzeti .json fajl. Za svaki sledeći plan ponovi preuzimanje.</li>
          </ol>
        </details>
        <details className="text-sm">
          <summary className="cursor-pointer font-medium">Nalepi JSON plana</summary>
          <div className="mt-3 space-y-2">
            <p className="text-muted-foreground">Bez dodatka možeš da otvoriš DevTools → Network u Garmin Connectu i ponovo učitaš plan. Filtriraj po <code>workout-service/workout/</code> i za zahtev s brojem plana izaberi Copy → Copy response. Ovde nalepi samo JSON odgovora.</p>
            <Textarea aria-label="JSON plana" value={pasted} onChange={e => setPasted(e.target.value)}
              placeholder='{"workoutName": "Push", "workoutSegments": […]}' spellCheck={false} className="max-h-48 font-mono text-xs" />
            <Button type="button" size="sm" variant="outline" disabled={!pasted.trim()}
              onClick={() => preview([new File([pasted], "Plan.json")])}>Prikaži plan</Button>
          </div>
        </details>
        <p className="text-xs text-muted-foreground">Fajl se čita na ovom uređaju. Life OS čuva samo podatke izabranih planova kada potvrdiš uvoz.</p>
      </div>}
      {!!errors.length && <div role="alert" className="space-y-1 break-words rounded-xl border border-destructive/40 p-3 text-sm text-destructive">
        {errors.map((message, i) => <p key={i}>{message}</p>)}
      </div>}
      {rows.map((row, i) => {
        const { plan, replaceId } = row;
        const change = (patch: Partial<Preview>) => setRows(rows.map((r, j) => i === j ? { ...r, ...patch } : r));
        return <section key={i} className="space-y-4 rounded-2xl border bg-card p-4 sm:p-5">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={row.selected} onChange={e => change({ selected: e.target.checked })} />
            <span className="break-all">{replaceId ? "Ažuriraj" : "Uvezi"} · {row.file}</span>
          </label>
          {replaceId && <p className="rounded-lg bg-amber-500/10 p-3 text-sm">
            Već postoji <Link className="font-medium underline" href={`/plans/workouts/${replaceId}`}>{existing.find(p => p.id === replaceId)?.name}</Link>.
            Ažuriranje zamenjuje naziv, uputstva i vežbe u tom planu. Ranije aktivnosti ostaju iste.
          </p>}
          <Input aria-label={`Naziv plana ${i + 1}`} maxLength={200} value={plan.name} className="font-semibold"
            onChange={e => change({ plan: { ...plan, name: e.target.value } })} />
          {problems[i] && <p role="alert" className="text-sm text-destructive">{problems[i]}</p>}
          {plan.notes && <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{plan.notes}</p>}
          {plan.exercises.map((e, j) => <div key={j} className="space-y-1.5">
            <h3 className="break-words text-sm font-semibold">{e.name}</h3>
            <PlannedSets sets={e.sets} />
          </div>)}
        </section>;
      })}
      {names.length > 0 && <details className="rounded-xl border bg-card p-4 text-sm">
        <summary className="cursor-pointer font-medium">Katalog vežbi · novih {names.filter(n => !matches.get(n)).length} od {names.length}</summary>
        <p className="mt-2 text-muted-foreground">Vežbe koje već imaš pod drugim nazivom možeš da povežeš pre čuvanja.</p>
        {names.map(name => <label key={name} className="mt-3 block space-y-1">
          <span className="break-words">{name}</span>
          <select className="h-10 w-full rounded-lg border bg-background px-2" value={matches.get(name) ?? ""}
            onChange={e => setMatches(new Map(matches).set(name, e.target.value))}>
            {!catalog.some(c => nameKey(c.name) === nameKey(name)) && <option value="">Dodaj u katalog</option>}
            {catalog.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>)}
      </details>}
      {rows.length > 0 && <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t bg-background py-4">
        <Button asChild variant="ghost"><Link href="/plans/workouts">Otkaži</Link></Button>
        <Button type="button" onClick={save} disabled={pending || !selected.length || problems.some(Boolean)}>
          {pending ? "Čuvanje…" : `Sačuvaj planove (${selected.length})`}
        </Button>
      </div>}
    </fieldset>
  );
}
