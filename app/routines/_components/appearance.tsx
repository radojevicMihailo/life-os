import { BookOpen, BriefcaseBusiness, ChevronDown, Coffee, Dumbbell, Heart, Moon, Sun, Sunrise } from "lucide-react";
import type { RoutinePlan } from "@/lib/routines/model";

export const symbols = {
  sunrise: [Sunrise, "Izlazak sunca"], sun: [Sun, "Sunce"], coffee: [Coffee, "Kafa"],
  work: [BriefcaseBusiness, "Posao"], activity: [Dumbbell, "Trening"], book: [BookOpen, "Knjiga"],
  moon: [Moon, "Mesec"], heart: [Heart, "Srce"],
} as const;
export const tones = {
  clay: ["var(--chart-1)", "Terakota"], green: ["var(--chart-2)", "Zelena"],
  gold: ["var(--chart-3)", "Zlatna"], violet: ["var(--chart-4)", "Ljubičasta"], blue: ["var(--chart-5)", "Plava"],
} as const;

export function RoutineSymbol({ plan }: { plan: RoutinePlan }) {
  const Icon = symbols[plan.icon][0];
  const color = tones[plan.color][0];
  return <span aria-hidden className="inline-grid size-11 shrink-0 place-items-center rounded-xl"
    style={{ color, backgroundColor: `color-mix(in srgb, ${color} 12%, transparent)` }}>
    <Icon className="size-6" />
  </span>;
}

export function RoutinePurpose({ purpose, expanded = false }: { purpose?: string; expanded?: boolean }) {
  if (!purpose) return null;
  return <details className="group/purpose min-w-0 text-sm" open={expanded}>
    <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 font-medium text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
      Svrha rutine <ChevronDown className="size-3.5 group-open/purpose:rotate-180" />
    </summary>
    <p className="max-h-60 overflow-y-auto border-l-2 border-primary/40 pl-3 leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{purpose}</p>
  </details>;
}
