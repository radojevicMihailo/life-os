import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { RefreshOnNewDay } from "@/app/_components/refresh-on-new-day";
import { loadDashboardCalendar } from "@/app/_lib/dashboard";
import { nextPlanItem } from "@/app/_lib/dashboard-model";
import { loadHabitOptions, loadRoutines } from "@/lib/routines/store";
import { RoutineGuide } from "../_components/guide";

async function nextAppointment(now: Date) {
  const data = await loadDashboardCalendar(now).catch(() => null);
  const next = data && nextPlanItem(data.plan, now);
  return next ? {
    title: next.title, now: now.getTime(), startsAt: Date.parse(next.startsAt),
    endsAt: next.endsAt ? Date.parse(next.endsAt) : undefined,
  } : null;
}

export default async function RoutineGuidePage() {
  const now = new Date();
  const { today } = await loadRoutines(now);
  if (!today.entries.length) redirect("/routines");
  const habitIds = today.entries.flatMap(entry => entry.plan.steps.flatMap(s => s.kind === "habit" && s.ref ? [s.ref] : []));
  const habits = habitIds.length ? await loadHabitOptions(today.day, habitIds) : [];
  return <div className="mx-auto max-w-3xl pb-6">
    <RefreshOnNewDay day={today.day} />
    <Link href="/" className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-primary">
      <ChevronLeft className="size-4" />Danas
    </Link>
    <RoutineGuide key={today.day} today={today} habits={habits} appointment={nextAppointment(now)} />
  </div>;
}
