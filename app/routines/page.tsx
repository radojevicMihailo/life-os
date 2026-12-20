import Link from "next/link";
import { History, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { loadRoutines } from "@/lib/routines/store";
import { RoutineLibrary } from "./_components/library";

export default async function RoutinesPage() {
  const data = await loadRoutines(new Date(), true);
  return <div className="mx-auto max-w-5xl space-y-7 pb-6">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b pb-5">
      <h1 className="font-serif text-5xl font-semibold tracking-tight dark:font-sans dark:text-4xl">Rutine</h1>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="ghost" className="min-h-11"><Link href="/routines/history"><History />Istorija</Link></Button>
        <Button asChild className="min-h-11"><Link href="/routines/edit"><Plus />Nova rutina</Link></Button>
      </div>
    </header>
    <RoutineLibrary {...data} />
  </div>;
}
