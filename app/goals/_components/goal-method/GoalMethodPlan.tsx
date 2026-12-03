import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { goalMethodEntry } from "@/db/schema/goal-method";
import { Button } from "@/components/ui/button";
import { belgradeCalendarDate } from "@/lib/day";
import { PlanEntry } from "./PlanEntry";
import { maxPlanYear, minPlanYear, planSections } from "./plan";

export async function GoalMethodPlan({
  year = belgradeCalendarDate().getFullYear(),
}: {
  year?: number;
}) {
  const rows = await db.select().from(goalMethodEntry).where(eq(goalMethodEntry.year, year));
  const entries = new Map(rows.map((entry) => [entry.slot, entry]));

  return (
    <section aria-labelledby="goal-method-title" className="rounded-2xl border border-border bg-card p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3 pb-4">
        <div className="space-y-1">
          <h1 id="goal-method-title" className="font-heading text-2xl font-semibold tracking-tight">Metod 1–6–4</h1>
          <p className="text-sm text-muted-foreground">
            Godišnji planer Jesseja Itzlera.{" "}
            <a className="underline underline-offset-4" href="https://thebigasscalendar.com/pages/the-1-6-4-method">Opis metode</a>
          </p>
        </div>
        <nav className="flex items-center gap-2" aria-label="Izbor godine">
          <Button variant="outline" size="icon-lg" asChild={year > minPlanYear} disabled={year === minPlanYear}>
            {year > minPlanYear ? (
              <Link href={`?year=${year - 1}`} scroll={false} aria-label="Prethodna godina">
                <ChevronLeft aria-hidden="true" />
              </Link>
            ) : <ChevronLeft aria-hidden="true" />}
          </Button>
          <span className="px-1 text-base font-semibold tabular-nums">{year}.</span>
          <Button variant="outline" size="icon-lg" asChild={year < maxPlanYear} disabled={year === maxPlanYear}>
            {year < maxPlanYear ? (
              <Link href={`?year=${year + 1}`} scroll={false} aria-label="Sledeća godina">
                <ChevronRight aria-hidden="true" />
              </Link>
            ) : <ChevronRight aria-hidden="true" />}
          </Button>
        </nav>
      </header>
      <div className="divide-y divide-border border-t border-border">
        {planSections.map((section) => (
          <section key={section.id} aria-labelledby={section.id} className="space-y-3 py-4 last:pb-0">
            <header className="space-y-0.5">
              <h2 id={section.id} className="font-heading text-base font-semibold">{section.title}</h2>
              <p className="text-sm text-muted-foreground">{section.description}</p>
            </header>
            <ul className={section.kind === "challenge" ? "" : "grid gap-2 sm:grid-cols-2"}>
              {section.slots.map((slot) => (
                <PlanEntry
                  key={`${year}-${slot.id}`}
                  year={year}
                  slot={slot.id}
                  name={slot.name}
                  period={slot.period}
                  isHabit={section.kind === "habit"}
                  entry={entries.get(slot.id)}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </section>
  );
}
