"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  addDays,
  addMonths,
  addWeeks,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { srLatn } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CalendarPeriodSelect } from "@/components/ui/calendar-period-select";
import { changeCalendarMonth, changeCalendarYear } from "@/lib/date-picker";
import type { TaskStatus } from "@/db/schema/tasks";
import { CreateTaskDialog, type CreateTaskDialogInitial } from "./CreateTaskDialog";

export type CalendarItem = {
  id: string;
  taskId: string | null;
  title: string;
  status: TaskStatus | null;
  kind: "due" | "action" | "gcal";
  source?: "task" | "google";
  accountIdx?: number;
  contextColor?: string | null;
  dateISO: string;
  endISO?: string;
  hasTime: boolean;
  meetUrl?: string;
  accountEmail?: string;
};

function isGcal(it: CalendarItem) {
  return it.source === "google" || it.kind === "gcal";
}

const googleAccents = ["var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--muted-foreground)"];

function eventStyle(it: CalendarItem): React.CSSProperties {
  const accent = isGcal(it)
    ? googleAccents[(it.accountIdx ?? 0) % googleAccents.length] ?? googleAccents[0]
    : it.contextColor && /^#[0-9a-fA-F]{6}$/.test(it.contextColor) ? it.contextColor : "var(--action)";
  return {
    borderColor: `color-mix(in srgb, ${accent} 55%, var(--border))`,
    borderInlineStartColor: accent,
    borderInlineStartWidth: 4,
    backgroundColor: `color-mix(in srgb, ${accent} 14%, var(--card))`,
  };
}

function GoogleEvent({
  item,
  className,
  style,
  title,
  children,
}: {
  item: CalendarItem;
  className: string;
  style: React.CSSProperties;
  title: string;
  children: React.ReactNode;
}) {
  const meetHref = (() => {
    if (!item.meetUrl) return null;
    try {
      const url = new URL(item.meetUrl);
      if (url.protocol !== "https:" || url.hostname !== "meet.google.com") return null;
      if (item.accountEmail) url.searchParams.set("authuser", item.accountEmail);
      return url.toString();
    } catch {
      return null;
    }
  })();
  const props = {
    className,
    style,
    title,
    onClick: (event: React.MouseEvent) => event.stopPropagation(),
  };
  return meetHref ? (
    <a {...props} href={meetHref} target="_blank" rel="noopener noreferrer" aria-label={`Otvori Google Meet: ${item.title}`}>
      {children}
    </a>
  ) : (
    <div {...props}>{children}</div>
  );
}

const ACTIVE_START_HOUR = 7;
const ACTIVE_END_HOUR = 23;
const ACTIVE_HOUR_PX = 56;

function hourPx(h: number) {
  return h >= ACTIVE_START_HOUR && h < ACTIVE_END_HOUR ? ACTIVE_HOUR_PX : 0;
}

const HOUR_TOPS: number[] = (() => {
  const out: number[] = [];
  let acc = 0;
  for (let h = 0; h < 24; h++) {
    out.push(acc);
    acc += hourPx(h);
  }
  out.push(acc);
  return out;
})();
const DAY_PX = HOUR_TOPS[24];

function minutesToPx(minutes: number) {
  const m = Math.max(0, Math.min(24 * 60, minutes));
  const h = Math.min(23, Math.floor(m / 60));
  return HOUR_TOPS[h] + ((m - h * 60) / 60) * hourPx(h);
}

function pxToMinutes(y: number) {
  if (y <= 0) return 0;
  if (y >= DAY_PX) return 24 * 60;
  let h = 0;
  while (h < 23 && HOUR_TOPS[h + 1] <= y) h++;
  const within = ((y - HOUR_TOPS[h]) / hourPx(h)) * 60;
  return h * 60 + within;
}

type ViewMode = "day" | "week" | "month";

const phoneQuery = "(max-width: 767px)";
function subscribeToViewport(callback: () => void) {
  const query = window.matchMedia(phoneQuery);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}
function isPhoneViewport() {
  return window.matchMedia(phoneQuery).matches;
}
function serverViewport() {
  return false;
}

const weekStartsOn = 1;

const statusDot: Record<TaskStatus, string> = {
  backlog: "bg-muted-foreground",
  in_progress: "bg-primary",
  waiting_for: "bg-chart-3",
  canceled: "bg-muted-foreground/65",
  done: "bg-chart-2",
};

export function CalendarView({
  items,
  contexts,
  toolbarExtras,
}: {
  items: CalendarItem[];
  contexts: { id: string; name: string; color: string | null }[];
  toolbarExtras?: React.ReactNode;
}) {
  const isPhone = useSyncExternalStore(subscribeToViewport, isPhoneViewport, serverViewport);
  const [chosenView, setView] = useState<ViewMode | null>(null);
  const view = chosenView ?? (isPhone ? "day" : "week");
  const [cursor, setCursor] = useState<Date>(new Date());
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogInitial, setDialogInitial] = useState<CreateTaskDialogInitial | null>(null);

  function openCreate(date: Date, withTime: boolean) {
    setDialogInitial({ date, withTime });
    setDialogOpen(true);
  }

  const days = useMemo(() => {
    if (view === "day") return [cursor];
    if (view === "week") {
      const start = startOfWeek(cursor, { weekStartsOn });
      return Array.from({ length: 7 }, (_, i) => addDays(start, i));
    }
    const start = startOfWeek(startOfMonth(cursor), { weekStartsOn });
    const end = endOfWeek(endOfMonth(cursor), { weekStartsOn });
    const out: Date[] = [];
    let d = start;
    while (d <= end) {
      out.push(d);
      d = addDays(d, 1);
    }
    return out;
  }, [view, cursor]);

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();
    for (const it of items) {
      // Google all-day dates are calendar dates, encoded as UTC midnight by our API.
      const dateOnly = isGcal(it) && !it.hasTime;
      const start = dateOnly ? parseISO(it.dateISO.slice(0, 10)) : new Date(it.dateISO);
      const end = it.endISO
        ? dateOnly ? parseISO(it.endISO.slice(0, 10)) : new Date(it.endISO)
        : null;
      for (const day of days) {
        const dayStart = startOfDay(day);
        const dayEnd = addDays(dayStart, 1);
        // End is exclusive: an event ending at midnight does not occupy the next day.
        const overlaps = end && end > start
          ? start < dayEnd && end > dayStart
          : isSameDay(start, day);
        if (!overlaps) continue;
        const k = format(day, "yyyy-MM-dd");
        const list = map.get(k) ?? [];
        list.push(it.hasTime ? {
          ...it,
          dateISO: new Date(Math.max(start.getTime(), dayStart.getTime())).toISOString(),
          endISO: end && end > start
            ? new Date(Math.min(end.getTime(), dayEnd.getTime())).toISOString()
            : it.endISO,
        } : it);
        map.set(k, list);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.dateISO.localeCompare(b.dateISO));
    }
    return map;
  }, [items, days]);

  function shift(dir: -1 | 1) {
    setCursor((c) => (
      view === "day" ? addDays(c, dir) : view === "week" ? addWeeks(c, dir) : addMonths(c, dir)
    ));
  }

  const title =
    view === "day"
      ? format(cursor, "EEE, d. MMM yyyy.", { locale: srLatn })
      : view === "week"
        ? `${format(days[0], "d. MMM", { locale: srLatn })} – ${format(days[6], "d. MMM yyyy.", { locale: srLatn })}`
        : format(cursor, "MMMM yyyy.", { locale: srLatn });

  const weekdayLabels = Array.from({ length: 7 }, (_, i) =>
    format(addDays(startOfWeek(new Date(), { weekStartsOn }), i), "EEE", { locale: srLatn }),
  );

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Button variant="outline" size="icon" onClick={() => shift(-1)} aria-label="Prethodno">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setCursor(new Date())}>
            Danas
          </Button>
          <Button variant="outline" size="icon" onClick={() => shift(1)} aria-label="Sledeće">
            <ChevronRight className="h-4 w-4" />
          </Button>
          <span data-testid="calendar-period" className="text-sm font-medium sm:ml-2">{title}</span>
          <CalendarPeriodSelect month={cursor.getMonth()} year={cursor.getFullYear()} onMonthChange={(month) => setCursor((date) => changeCalendarMonth(date, month))} onYearChange={(year) => setCursor((date) => changeCalendarYear(date, year))} />
          {toolbarExtras}
        </div>
        <div role="group" aria-label="Prikaz kalendara" className="inline-flex rounded-full border border-border bg-card shadow-sm p-0.5 text-sm">
          <button
            type="button"
            onClick={() => setView("day")}
            aria-pressed={view === "day"}
            className={`min-h-11 rounded-full px-3 py-1 ${view === "day" ? "bg-accent text-foreground" : "text-foreground/70"}`}
          >
            Dan
          </button>
          <button
            type="button"
            onClick={() => setView("week")}
            aria-pressed={view === "week"}
            className={`min-h-11 rounded-full px-3 py-1 ${
              view === "week" ? "bg-accent text-foreground" : "text-foreground/70"
            }`}
          >
            Nedelja
          </button>
          <button
            type="button"
            onClick={() => setView("month")}
            aria-pressed={view === "month"}
            className={`min-h-11 rounded-full px-3 py-1 ${
              view === "month" ? "bg-accent text-foreground" : "text-foreground/70"
            }`}
          >
            Mesec
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-md" role="region" aria-label="Datumi u kalendaru" tabIndex={0}>
        {view === "month" ? (
          <div className="grid min-w-[700px] grid-cols-7 gap-px overflow-hidden rounded-md border bg-border text-sm md:min-w-0">
            {weekdayLabels.map((d) => (
              <div
                key={d}
                className="bg-muted/40 px-2 py-1 text-sm font-medium text-muted-foreground"
              >
                {d}
              </div>
            ))}
            {days.map((day) => {
              const key = format(day, "yyyy-MM-dd");
              const dayItems = byDay.get(key) ?? [];
              const muted = !isSameMonth(day, cursor);
              const today = isSameDay(day, new Date());
              return (
                <div
                  key={key}
                  onClick={() => openCreate(day, false)}
                  className={`min-h-[130px] cursor-pointer bg-card p-1.5 hover:bg-accent/40 ${
                    muted ? "opacity-50" : ""
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between">
                    <span
                      className={`text-sm ${
                        today
                          ? "rounded bg-primary px-1.5 py-0.5 font-semibold text-primary-foreground"
                          : "text-muted-foreground"
                      }`}
                    >
                      {format(day, "d")}
                    </span>
                    {dayItems.length > 0 && (
                      <span className="text-xs text-muted-foreground">{dayItems.length}</span>
                    )}
                  </div>
                  <ul className="space-y-0.5">
                    {dayItems.map((it) =>
                      isGcal(it) ? (
                        <li key={it.id} onClick={(e) => e.stopPropagation()}>
                          <GoogleEvent
                            item={it}
                            title={it.title}
                            className="flex items-center gap-1 truncate rounded border px-1.5 py-1 text-sm font-medium"
                            style={eventStyle(it)}
                          >
                            {it.hasTime && (
                              <span className="text-xs tabular-nums text-muted-foreground">
                                {format(new Date(it.dateISO), "HH:mm")}
                              </span>
                            )}
                            <span className="truncate">{it.title}</span>
                          </GoogleEvent>
                        </li>
                      ) : (
                        <li key={it.id} onClick={(e) => e.stopPropagation()}>
                          <Link
                            href={`/tasks/${it.taskId!}`}
                            title={`${it.title} (${it.kind === "due" ? "rok" : "termin rada"})`}
                            className={`flex items-center gap-1 truncate rounded border px-1.5 py-1 text-sm ${
                              it.status === "done" || it.status === "canceled"
                                ? "text-muted-foreground line-through"
                                : ""
                            }`}
                            style={eventStyle(it)}
                          >
                            <span
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusDot[it.status!]}`}
                            />
                            {it.hasTime && (
                              <span className="text-xs tabular-nums text-muted-foreground">
                                {format(new Date(it.dateISO), "HH:mm")}
                              </span>
                            )}
                            <span className="truncate">{it.title}</span>
                          </Link>
                        </li>
                      ),
                    )}
                  </ul>
                </div>
              );
            })}
          </div>
        ) : (
          <Timeline days={days} byDay={byDay} onCreate={openCreate} />
        )}
      </div>

      <CreateTaskDialog
        key={dialogOpen ? dialogInitial?.date.toISOString() ?? "open" : "closed"}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        initial={dialogInitial}
        contexts={contexts}
      />
    </div>
  );
}

function Timeline({
  days,
  byDay,
  onCreate,
}: {
  days: Date[];
  byDay: Map<string, CalendarItem[]>;
  onCreate: (date: Date, withTime: boolean) => void;
}) {
  const hours = Array.from(
    { length: ACTIVE_END_HOUR - ACTIVE_START_HOUR },
    (_, i) => ACTIVE_START_HOUR + i,
  );
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  const today = now;
  const todayIdx = days.findIndex((d) => isSameDay(d, today));
  const nowTop = minutesToPx(today.getHours() * 60 + today.getMinutes());

  return (
    <div className={`${days.length > 1 ? "min-w-[840px] md:min-w-0" : ""} overflow-hidden rounded-2xl border border-border bg-card shadow-sm`}>
      <div
        className="grid border-b bg-muted/40"
        style={{ gridTemplateColumns: `56px repeat(${days.length}, minmax(0, 1fr))` }}
      >
        <div className="px-2 py-1 text-xs text-muted-foreground">Ceo dan</div>
        {days.map((day) => {
          const isToday = isSameDay(day, today);
          return (
            <div
              key={`h-${format(day, "yyyy-MM-dd")}`}
              className="border-l px-2 py-1 text-sm font-medium"
            >
              <div className="text-muted-foreground">{format(day, "EEE", { locale: srLatn })}</div>
              <div
                className={
                  isToday
                    ? "inline-block rounded bg-primary px-1.5 font-semibold text-primary-foreground"
                    : "font-semibold"
                }
              >
                {format(day, "d")}
              </div>
            </div>
          );
        })}
      </div>

      <div
        className="grid border-b"
        style={{ gridTemplateColumns: `56px repeat(${days.length}, minmax(0, 1fr))` }}
      >
        <div className="bg-muted/20" />
        {days.map((day) => {
          const key = format(day, "yyyy-MM-dd");
          const dayItems = byDay.get(key) ?? [];
          const allDay = dayItems.filter((i) => !i.hasTime);
          return (
            <div
              key={`ad-${key}`}
              onClick={() => onCreate(day, false)}
              className="min-h-[28px] cursor-pointer border-l p-1 hover:bg-accent/40"
            >
              <ul className="space-y-0.5">
                {allDay.map((it) =>
                  isGcal(it) ? (
                    <li key={it.id} onClick={(e) => e.stopPropagation()}>
                      <GoogleEvent
                        item={it}
                        title={it.title}
                        className="truncate rounded border px-1.5 py-1 text-sm font-medium"
                        style={eventStyle(it)}
                      >
                        {it.title}
                      </GoogleEvent>
                    </li>
                  ) : (
                    <li key={it.id} onClick={(e) => e.stopPropagation()}>
                      <Link
                        href={`/tasks/${it.taskId!}`}
                        title={`${it.title} (${it.kind === "due" ? "rok" : "termin rada"})`}
                        className={`flex items-center gap-1 truncate rounded border px-1.5 py-1 text-sm ${
                          it.status === "done" || it.status === "canceled"
                            ? "text-muted-foreground line-through"
                            : ""
                        }`}
                        style={eventStyle(it)}
                      >
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusDot[it.status!]}`}
                        />
                        <span className="truncate">{it.title}</span>
                      </Link>
                    </li>
                  ),
                )}
              </ul>
            </div>
          );
        })}
      </div>

      <div
        className="relative grid"
        style={{ gridTemplateColumns: `56px repeat(${days.length}, minmax(0, 1fr))`, height: DAY_PX }}
      >
        <div className="relative">
          {[...hours, ACTIVE_END_HOUR].map((h) => {
            const label = `${h.toString().padStart(2, "0")}:00`;
            const isFirst = h === ACTIVE_START_HOUR;
            const isLast = h === ACTIVE_END_HOUR;
            const top = isFirst ? 0 : isLast ? DAY_PX : HOUR_TOPS[h];
            return (
              <div
                key={h}
                className="absolute right-1 text-xs tabular-nums text-muted-foreground"
                style={{
                  top,
                  transform: isFirst ? undefined : isLast ? "translateY(-100%)" : "translateY(-50%)",
                }}
              >
                {label}
              </div>
            );
          })}
        </div>

        {days.map((day, idx) => {
          const key = format(day, "yyyy-MM-dd");
          const dayItems = byDay.get(key) ?? [];
          const timed = dayItems.filter((i) => i.hasTime);
          const isToday = idx === todayIdx;
          return (
            <div
              key={`t-${key}`}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const y = e.clientY - rect.top;
                const raw = pxToMinutes(y);
                const minutes = Math.max(0, Math.min(24 * 60 - 15, Math.round(raw / 15) * 15));
                const d = new Date(day);
                d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
                onCreate(d, true);
              }}
              className="relative cursor-pointer border-l hover:bg-accent/20"
            >
              {isToday && (
                <div
                  className="pointer-events-none absolute left-0 right-0 z-10 border-t-2 border-red-500"
                  style={{ top: nowTop }}
                >
                  <span className="absolute -left-1 -top-1.5 h-2.5 w-2.5 rounded-full bg-red-500" />
                </div>
              )}
              {hours.map((h) => (
                <div key={`hr-${h}`}>
                  <div
                    className="absolute left-0 right-0 border-t border-border/60"
                    style={{ top: HOUR_TOPS[h] }}
                  />
                  <div
                    className="absolute left-0 right-0 border-t border-border/40"
                    style={{ top: HOUR_TOPS[h] + hourPx(h) / 2 }}
                  />
                </div>
              ))}
              {timed.map((it) => {
                const start = new Date(it.dateISO);
                const startMin = start.getHours() * 60 + start.getMinutes();
                const end = it.endISO ? new Date(it.endISO) : null;
                const endMin = end
                  ? Math.min(24 * 60, end.getHours() * 60 + end.getMinutes() || 24 * 60)
                  : startMin + 30;
                const top = minutesToPx(startMin);
                const height = Math.max(16, minutesToPx(endMin) - top);
                if (isGcal(it)) {
                  return (
                    <GoogleEvent
                      item={it}
                      key={it.id}
                      title={`${format(start, "HH:mm")} ${it.title}`}
                      className="absolute left-1 right-1 flex items-start gap-1 overflow-hidden rounded border px-1.5 py-1 text-sm leading-tight"
                      style={{ ...eventStyle(it), top, height: Math.max(44, height) }}
                    >
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                        {format(start, "HH:mm")}
                      </span>
                      <span className="truncate font-medium">{it.title}</span>
                    </GoogleEvent>
                  );
                }
                const muted = it.status === "done" || it.status === "canceled";
                return (
                  <Link
                    key={it.id}
                    onClick={(e) => e.stopPropagation()}
                    href={`/tasks/${it.taskId!}`}
                    title={`${it.title} (${it.kind === "due" ? "rok" : "termin rada"})`}
                    className={`absolute left-1 right-1 overflow-hidden rounded border px-1.5 py-1 text-sm leading-tight ${
                      muted ? "text-muted-foreground line-through" : ""
                    }`}
                    style={{ ...eventStyle(it), top, height: Math.max(44, height) }}
                  >
                    <span className="flex items-center gap-1">
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusDot[it.status!]}`}
                      />
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {format(start, "HH:mm")}
                      </span>
                    </span>
                    <span className="block truncate">{it.title}</span>
                  </Link>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
