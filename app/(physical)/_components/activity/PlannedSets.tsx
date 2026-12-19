import type { PlannedSet } from "@/lib/physical/types";

function targetText(set: PlannedSet) {
  const { end, weightKg, rest, phase } = set;
  return [
    phase === "warmup" ? "Zagrevanje" : phase === "cooldown" ? "Rashlađivanje" : null,
    weightKg != null ? `${weightKg.toLocaleString("sr-Latn-RS")} kg` : null,
    end === "lap" ? "LAP" : "reps" in end ? `${end.reps} pon.` : `${end.seconds} s`,
    rest === "lap" ? "pauza do LAP" : rest != null ? `pauza ${rest} s` : null,
  ].filter(Boolean).join(" · ");
}

export function PlannedSetLine({ set, index }: { set: PlannedSet; index: number }) {
  return (
    <span className="inline-flex min-w-0 gap-2 align-top text-sm tabular-nums">
      <span className="text-muted-foreground">{index + 1}.</span>
      <span className="min-w-0">
        <span>{targetText(set)}</span>
        {set.note && <span className="block whitespace-pre-wrap break-words text-xs text-muted-foreground">{set.note}</span>}
        {set.restNote && <span className="block whitespace-pre-wrap break-words text-xs text-muted-foreground">Pauza · {set.restNote}</span>}
      </span>
    </span>
  );
}

export function PlannedSets({ sets }: { sets: PlannedSet[] }) {
  return (
    <ol className="divide-y rounded-lg bg-primary/5 px-3">
      {sets.map((set, i) => <li key={i} className="py-2"><PlannedSetLine set={set} index={i} /></li>)}
    </ol>
  );
}
