import Link from "next/link";
import { Card } from "@/components/ui/card";
import type { WorkoutPlanListRow } from "@/lib/queries/physical";

export function WorkoutPlanList({ rows }: { rows: WorkoutPlanListRow[] }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">Još nema šablona treninga.</p>;
  return (
    <ul className="space-y-2">
      {rows.map((p) => (
        <li key={p.id}>
          <Link href={`/plans/workouts/${p.id}`}>
            <Card className="px-4 py-3 hover:bg-accent">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="break-words text-sm font-medium">{p.name}</div>
                <div className="text-xs text-muted-foreground">
                  {p.blocks?.garminWorkoutId && <span className="mr-2 rounded bg-primary/10 px-2 py-1 font-medium text-primary">Garmin</span>}
                  {p.blocks?.items.length && p.blocks.items.every(b => b.details.setTargets)
                    ? `Serija ukupno · ${p.blocks.items.reduce((n, b) => n + b.details.setTargets!.length, 0)}`
                    : p.blocks ? `${p.blocks.items.length} delova` : `${p.exerciseCount} vežbi`}
                </div>
              </div>
              {p.notes ? (
                <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">{p.notes}</p>
              ) : null}
            </Card>
          </Link>
        </li>
      ))}
    </ul>
  );
}
