import { Suspense } from "react";
import { belgradeDayKey } from "@/lib/day";
import { CalendarPanel, DashboardPanelLoading, GoalsPanel, HabitsPanel, TasksPanel } from "./_components/dashboard-panels";
import { RoutinePanel } from "./routines/_components/panel";

export const dynamic = "force-dynamic";

export default function Home() {
  const now = new Date();
  const todayLabel = new Intl.DateTimeFormat("sr-Latn-RS", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Europe/Belgrade",
  }).format(now);

  return (
    <div className="today-dashboard pb-8">
      <header className="grid items-center gap-x-3 gap-y-1 border-b border-border pb-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:pb-6">
        <h1 className="font-serif text-5xl font-semibold tracking-tight sm:text-6xl dark:font-sans dark:text-4xl dark:sm:text-5xl">Danas</h1>
        <time dateTime={belgradeDayKey(now)} className="font-serif text-lg text-primary italic first-letter:uppercase sm:text-2xl dark:font-sans dark:text-sm dark:text-muted-foreground dark:not-italic">
          {todayLabel}
        </time>
      </header>

      <Suspense fallback={<div aria-hidden className="min-h-11" />}>
        <RoutinePanel now={now} />
      </Suspense>
      <div className="mt-5 grid items-start gap-4 sm:mt-7 lg:grid-cols-2 xl:grid-cols-3">
        <Suspense fallback={<DashboardPanelLoading title="Prioritetni zadaci" />}>
          <TasksPanel now={now} />
        </Suspense>
        <Suspense fallback={<DashboardPanelLoading title="Današnji plan" />}>
          <CalendarPanel now={now} />
        </Suspense>
        <div className="grid min-w-0 items-start gap-4 lg:col-span-2 lg:grid-cols-2 xl:col-span-1 xl:grid-cols-1">
          <Suspense fallback={<DashboardPanelLoading title="Navike" />}>
            <HabitsPanel now={now} />
          </Suspense>
          <Suspense fallback={<DashboardPanelLoading title="Finansijski ciljevi" />}>
            <GoalsPanel />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
