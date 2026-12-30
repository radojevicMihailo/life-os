"use client";

import { useTransition } from "react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { toast } from "sonner";
import { Archive, ArchiveRestore, CircleCheck, CirclePause, CirclePlay, Clock3, Ellipsis, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Habit } from "@/db/schema/habits";
import { WEEKDAY_LABELS } from "@/lib/habits/schedule";
import { habitStatus, statusLabels } from "@/lib/habits/status";
import { archiveHabit, changeHabitStatus, deleteHabit, unarchiveHabit } from "../_actions/habits";
import { HabitStatusSelect } from "./HabitStatusSelect";

const icons = { active: CirclePlay, paused: CirclePause, completed: CircleCheck, scheduled: Clock3 };

export function HabitManageRow({ habit, today }: { habit: Habit; today: string }) {
  const [pending, startTransition] = useTransition();
  const archived = !!habit.archivedAt;
  const status = habitStatus(habit, today);
  const Icon = archived ? Archive : icons[status];
  const cadence = habit.cadence === "weekly_target" ? `${habit.weeklyTarget}× nedeljno`
    : habit.cadence === "weekdays" ? WEEKDAY_LABELS.filter((_, i) => habit.weekdays & (1 << i)).join(", ") : "Svakog dana";
  const edit = `/habits/${habit.id}/edit?from=manage`;

  function run(action: () => ReturnType<typeof changeHabitStatus>, message: string) {
    startTransition(async () => {
      try {
        const result = await action();
        if (!result.ok) toast.error(result.error);
        else toast.success(message);
      } catch {
        toast.error("Promena nije potvrđena. Proveri vezu i pokušaj ponovo.");
      }
    });
  }

  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-2 py-2 pr-1 pl-3 sm:px-4 sm:py-3" aria-busy={pending}>
      <div className="flex min-w-0 flex-1 items-start gap-2">
        <Icon aria-hidden className={`mt-0.5 hidden size-5 shrink-0 sm:block ${!archived && status === "active" ? "text-chart-2" : "text-muted-foreground"}`} />
        <div className="min-w-0 break-words">
          <Link href={edit} className="font-medium hover:underline">{habit.title}</Link>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {cadence}
            {habit.kind === "count" && ` · Cilj ${habit.targetCount} ${habit.unit ?? ""}`}
            {status === "scheduled" && ` · Od ${format(parseISO(habit.startDate), "dd.MM.yyyy.")}`}
          </p>
        </div>
      </div>
      <div className="flex items-center justify-between gap-0.5 max-[360px]:w-full">
        {archived ? (
          <Button variant="outline" disabled={pending}
            onClick={() => run(() => unarchiveHabit(habit.id), "Navika je vraćena na spisak.")}>
            <ArchiveRestore />Vrati naviku
          </Button>
        ) : (
          <HabitStatusSelect label={`Status navike: ${habit.title}`} value={status} disabled={pending}
            onChange={next => run(() => changeHabitStatus(habit.id, next), `${habit.title} · ${statusLabels[next]}`)} />
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-lg" disabled={pending} aria-label={`Opcije za ${habit.title}`}><Ellipsis /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-48 [&_[role=menuitem]]:min-h-11">
            <DropdownMenuItem asChild><Link href={edit}><Pencil />Izmeni naviku</Link></DropdownMenuItem>
            {!archived && <DropdownMenuItem onSelect={() => run(() => archiveHabit(habit.id), "Navika je arhivirana.")}>
              <Archive />Arhiviraj naviku
            </DropdownMenuItem>}
            <DropdownMenuItem variant="destructive" onSelect={() => {
              if (confirm(`Obriši naviku „${habit.title}“ i sve njene evidencije?`)) {
                run(() => deleteHabit(habit.id), "Navika je obrisana.");
              }
            }}><Trash2 />Obriši naviku</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  );
}
