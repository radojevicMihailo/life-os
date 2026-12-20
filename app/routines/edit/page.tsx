import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { loadCatalog, loadRoutines } from "@/lib/routines/store";
import type { RoutinePlan } from "@/lib/routines/model";
import { RoutineEditor } from "../_components/editor";

export default async function EditRoutinePage({ searchParams }: {
  searchParams: Promise<{ id?: string; mode?: string; period?: string }>;
}) {
  const { id, mode, period } = await searchParams;
  const [{ templates, today }, catalog] = await Promise.all([loadRoutines(new Date()), loadCatalog()]);
  const source = templates.find(t => t.id === id);
  const entry = today.entries.find(e => e.id === id);
  if ((id && !source) || (mode === "today" && !entry) || (mode === "copy" && !source)) notFound();

  const copy = mode === "copy";
  const daily = mode === "today" ? entry : undefined;
  const initial: RoutinePlan = daily?.plan ?? source?.plan ?? {
    title: "", icon: "sunrise", color: "clay", days: 127, time: "", remind: false,
    steps: [{ id: randomUUID(), title: "", minutes: 5, optional: false, kind: "plain", ref: null }],
  };
  const plan = copy ? {
    ...initial, title: initial.title.slice(0, 91) + " (kopija)", remind: false,
    steps: initial.steps.map(s => ({ ...s, id: randomUUID() })),
  } : initial;
  return <RoutineEditor key={`${mode}:${id}:${period}`} initial={plan} daily={daily}
    initialPeriod={source?.period ?? (typeof period === "string" ? period : "Jutro")}
    target={source && !copy ? { id: source.id, revision: source.revision, active: source.active } : null}
    copy={copy} catalog={catalog} choices={today.choices} />;
}
