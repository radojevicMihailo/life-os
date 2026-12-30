import Link from "next/link";
import { desc } from "drizzle-orm";
import { ChevronLeft, Plus } from "lucide-react";
import { RefreshOnNewDay } from "@/app/_components/refresh-on-new-day";
import { Button } from "@/components/ui/button";
import { db } from "@/db";
import { habit } from "@/db/schema/habits";
import { belgradeDayKey } from "@/lib/day";
import { HabitList } from "../_components/HabitList";

export const dynamic = "force-dynamic";

export default async function ManageHabitsPage() {
  const today = belgradeDayKey(new Date());
  const habits = await db.select().from(habit).orderBy(habit.sortOrder, desc(habit.createdAt), habit.id);
  return (
    <div className="mx-auto max-w-4xl space-y-4 text-sm sm:space-y-5">
      <RefreshOnNewDay day={today} />
      <header className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Link href="/habits" className="inline-flex min-h-10 items-center gap-1 text-muted-foreground hover:underline">
            <ChevronLeft className="size-4" />Navike
          </Link>
          <Button asChild variant="outline"><Link href="/habits/new?from=manage"><Plus />Nova navika</Link></Button>
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">Sve navike</h1>
        <p className="text-muted-foreground">
          Pauza čuva tvoj niz i dosadašnje upise.
        </p>
      </header>
      <HabitList habits={habits} today={today} />
    </div>
  );
}
