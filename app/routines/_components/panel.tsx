import Link from "next/link";
import { ArrowRight, ListOrdered } from "lucide-react";
import { loadDashboardCalendar } from "@/app/_lib/dashboard";
import { nextPlanItem } from "@/app/_lib/dashboard-model";
import { loadRoutines } from "@/lib/routines/store";
import { RoutineGuide } from "./guide";

async function nextAppointment(now: Date) {
  const data = await loadDashboardCalendar(now).catch(() => null);
  const next = data && nextPlanItem(data.plan, now);
  return next ? {
    title: next.title, now: now.getTime(), startsAt: Date.parse(next.startsAt),
    endsAt: next.endsAt ? Date.parse(next.endsAt) : undefined,
  } : null;
}

export async function RoutinePanel({ now }: { now: Date }) {
  const data = await loadRoutines(now).catch(() => null);
  if (!data?.today.entries.length) {
    const create = data && !data.today.choices.length;
    return <Link href={create ? "/routines/edit" : "/routines"} className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-primary">
      <ListOrdered className="size-4 shrink-0" />
      {!data ? "Rutine trenutno nisu dostupne" : create ? "Napravi prvu rutinu" : "Izaberi rutinu za danas"}
      <ArrowRight className="size-4 shrink-0" />
    </Link>;
  }
  return <RoutineGuide key={data.today.day} today={data.today} appointment={nextAppointment(now)} />;
}
