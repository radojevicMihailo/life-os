import { notFound } from "next/navigation";
import { CalendarView, type CalendarItem } from "../../_components/CalendarView";

export const dynamic = "force-dynamic";

const samples = [
  { title: "Pregled budžeta", kind: "action", hour: 9, status: "in_progress" },
  { title: "Sastanak", kind: "gcal", hour: 10, accountIdx: 0, status: null },
  { title: "Termin", kind: "gcal", hour: 11, accountIdx: 1, status: null },
  { title: "Rad na projektu", kind: "action", hour: 12, status: "backlog", contextColor: "#8556a1" },
  { title: "Dnevni pregled", kind: "action", hour: 13, status: "done" },
] as const;

export default function CalendarExamples() {
  if (process.env.NODE_ENV !== "development") notFound();

  const today = new Date();
  const items: CalendarItem[] = samples.map(({ title, kind, hour, status, ...extra }, index) => {
    const start = new Date(today);
    start.setHours(hour, 0, 0, 0);
    const end = new Date(start);
    end.setHours(hour + 1);
    const id = `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`;
    return { id, taskId: kind === "gcal" ? null : id, title, kind, status, ...extra, dateISO: start.toISOString(), endISO: end.toISOString(), hasTime: true };
  });

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-semibold">Kalendar sa primerima</h1>
        <p className="mt-1 text-sm text-muted-foreground">Pet probnih događaja za danas · zadaci, dva Google naloga i zadatak sa bojom konteksta.</p>
      </header>
      <CalendarView items={items} contexts={[]} />
    </div>
  );
}
