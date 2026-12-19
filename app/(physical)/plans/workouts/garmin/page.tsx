import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { getExercises, getWorkoutPlans } from "@/lib/queries/physical";
import { GarminImportForm } from "./GarminImportForm";

export const dynamic = "force-dynamic";

export default async function GarminPage() {
  const [plans, exercises] = await Promise.all([getWorkoutPlans(), getExercises()]);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/plans/workouts" className="inline-flex items-center text-sm text-muted-foreground hover:underline">
        <ChevronLeft className="size-4" /> Planovi treninga
      </Link>
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">Uvezi iz Garmina</h1>
        <p className="text-sm text-muted-foreground">
          Izaberi planove treninga snage iz Garmin Connecta. Pre čuvanja možeš da proveriš svaku seriju.
        </p>
      </header>
      <GarminImportForm
        existing={plans.map(p => ({ id: p.id, name: p.name, garminWorkoutId: p.blocks?.garminWorkoutId }))}
        catalog={exercises.map(e => ({ id: e.id, name: e.name }))}
      />
    </div>
  );
}
