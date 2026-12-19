import Link from "next/link";
import { ChevronLeft, FileUp, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getWorkoutPlans } from "@/lib/queries/physical";
import { WorkoutPlanList } from "../../_components/WorkoutPlanList";

export const dynamic = "force-dynamic";

export default async function WorkoutPlansPage() {
  const rows = await getWorkoutPlans();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/plans" className="inline-flex items-center text-sm text-muted-foreground hover:underline">
        <ChevronLeft className="h-4 w-4" /> Planovi
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Planovi treninga</h1>
          <p className="text-sm text-muted-foreground">Vežbe, serije i ciljevi za sledeći trening.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline">
            <Link href="/plans/workouts/garmin"><FileUp />Uvezi iz Garmina</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/plans/workouts/new"><Plus />Novi plan</Link>
          </Button>
        </div>
      </div>
      <WorkoutPlanList rows={rows} />
    </div>
  );
}
