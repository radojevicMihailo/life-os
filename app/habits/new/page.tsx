import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { HabitForm } from "../_components/HabitForm";

export const dynamic = "force-dynamic";

export default async function NewHabitPage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const back = (await searchParams).from === "manage" ? "/habits/manage" : "/habits";
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header className="space-y-1">
        <Link
          href={back}
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:underline"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> {back === "/habits" ? "Navike" : "Sve navike"}
        </Link>
        <h1 className="text-2xl font-semibold">Nova navika</h1>
      </header>
      <HabitForm mode="create" back={back} />
    </div>
  );
}
