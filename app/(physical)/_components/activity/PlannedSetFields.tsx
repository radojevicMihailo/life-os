import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { PlannedSet } from "@/lib/physical/types";
import { NumberInput } from "./NumberInput";
import { PlannedSetLine } from "./PlannedSets";

export function PlannedSetFields({ sets, onChange }: { sets: PlannedSet[]; onChange: (sets: PlannedSet[]) => void }) {
  return <div className="space-y-2">
    <p className="text-sm font-medium">Planirane serije</p>
    {sets.map((set, i) => {
      function update(patch: Partial<PlannedSet>) {
        onChange(sets.map((s, j) => i === j ? { ...s, ...patch } : s));
      }
      const end = set.end === "lap" ? "lap" : "reps" in set.end ? "reps" : "time";
      const rest = typeof set.rest === "number" ? "time" : set.rest ?? "none";
      return <details className="rounded-lg border p-3" key={i}>
        <summary className="cursor-pointer"><PlannedSetLine set={set} index={i} /></summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <NumberInput label="Planirana težina" unit="kg" value={set.weightKg}
            onChange={n => update({ weightKg: n ?? undefined })} />
          <label className="space-y-2 text-sm font-medium">Beleška serije
            <Input maxLength={2000} className="h-12" value={set.note ?? ""} onChange={e => update({ note: e.target.value || undefined })} />
          </label>
          <div className="space-y-2">
            <label className="block text-sm font-medium">Kraj serije
              <select className="mt-2 h-10 w-full rounded-lg border bg-background px-2" value={end}
                onChange={e => update({ end: e.target.value === "lap" ? "lap" : e.target.value === "time" ? { seconds: 30 } : { reps: 8 } })}>
                <option value="lap">Dugme LAP</option>
                <option value="reps">Ponavljanja</option>
                <option value="time">Vreme</option>
              </select>
            </label>
            {set.end !== "lap" && <Input type="number" required min={1} aria-label={end === "time" ? "Trajanje u sekundama" : "Broj ponavljanja"}
              value={("reps" in set.end ? set.end.reps : set.end.seconds) || ""}
              onChange={e => update({ end: end === "time" ? { seconds: Number(e.target.value) } : { reps: Number(e.target.value) } })} />}
          </div>
          <div className="space-y-2">
            <label className="block text-sm font-medium">Pauza
              <select className="mt-2 h-10 w-full rounded-lg border bg-background px-2" value={rest}
                onChange={e => update(e.target.value === "none" ? { rest: undefined, restNote: undefined } : { rest: e.target.value === "time" ? 60 : "lap" })}>
                <option value="none">Bez pauze</option>
                <option value="lap">Do pritiska na LAP</option>
                <option value="time">Vreme</option>
              </select>
            </label>
            {typeof set.rest === "number" && <Input type="number" required min={1} aria-label="Pauza u sekundama" value={set.rest || ""}
              onChange={e => update({ rest: Number(e.target.value) })} />}
          </div>
          {sets.length > 1 && <Button type="button" size="sm" variant="ghost" className="justify-self-start text-destructive"
            onClick={() => onChange(sets.filter((_, j) => j !== i))}><Trash2 /> Ukloni seriju</Button>}
        </div>
      </details>;
    })}
    <Button type="button" variant="outline" size="sm" disabled={sets.length >= 99}
      onClick={() => onChange([...sets, { ...sets[sets.length - 1] }])}><Plus /> Dodaj seriju</Button>
  </div>;
}
