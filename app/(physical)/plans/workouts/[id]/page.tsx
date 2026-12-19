import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Play } from "lucide-react";
import { getRecordingCatalog, getWorkoutPlan } from "@/lib/queries/physical";
import { resolvePlanBlocks } from "@/lib/physical/planAdapter";
import { Button } from "@/components/ui/button";
import { WorkoutPlanForm } from "../../../_components/WorkoutPlanForm";
import { PlannedSets } from "../../../_components/activity/PlannedSets";

export const dynamic = "force-dynamic";

export default async function EditWorkoutPlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getWorkoutPlan(id);
  if (!data) notFound();
  const { name, notes, archivedAt } = data.plan;
  const blocks = resolvePlanBlocks(data.plan.blocks, data.exercises);
  const catalog = await getRecordingCatalog(blocks.items.flatMap(b => b.exerciseId ? [b.exerciseId] : []));
  const form = <WorkoutPlanForm {...catalog} initial={{ id, name, notes, archivedAt, blocks }} />;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/plans/workouts" className="inline-flex items-center text-sm text-muted-foreground hover:underline">
        <ChevronLeft className="size-4" /> Planovi treninga
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="break-words text-2xl font-semibold">{name}</h1>
        {!archivedAt && <Button asChild size="sm">
          <Link href={`/activities/new?source=plan:${id}`}><Play /> Zabeleži iz plana</Link>
        </Button>}
      </div>
      {blocks.items.length && blocks.items.every(b => b.details.setTargets) ? <>
        {notes && <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{notes}</p>}
        <ol className="space-y-4">
          {blocks.items.map((block, i) => <li key={i} className="space-y-3 rounded-xl border bg-card p-4">
            <h2 className="break-words font-semibold">
              {block.details.label || catalog.exercises.find(e => e.id === block.exerciseId)?.name || "Vežba"}
            </h2>
            {block.details.note && <p className="whitespace-pre-wrap break-words text-sm">{block.details.note}</p>}
            <PlannedSets sets={block.details.setTargets!} />
          </li>)}
        </ol>
        <details>
          <summary className="cursor-pointer border-t py-4 font-medium">Uredi plan</summary>
          {form}
        </details>
      </> : form}
    </div>
  );
}
