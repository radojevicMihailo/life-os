import { createElement, type ReactNode } from "react";
import { PassThrough } from "node:stream";
import { renderToStaticMarkup, renderToPipeableStream } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import Home from "./page";
import { NavTree } from "@/components/nav-tree";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/routines/store", () => ({ loadRoutines: loaders.routines }));
vi.mock("@/app/habits/_actions/logs", () => ({ upsertLog: vi.fn() }));
vi.mock("@/app/(tasks)/_actions/tasks", () => ({ setTaskStatus: vi.fn(), updateTask: vi.fn() }));
const loaders = vi.hoisted(() => ({ routines: vi.fn(), habits: vi.fn(), goals: vi.fn(), tasks: vi.fn(), calendar: vi.fn() }));
vi.mock("./_lib/dashboard", () => ({ loadDashboardHabits: loaders.habits, loadDashboardGoals: loaders.goals, loadDashboardTasks: loaders.tasks, loadDashboardCalendar: loaders.calendar }));
beforeEach(() => {
  loaders.routines.mockResolvedValue({ today: { entries: [], choices: [] } });
  loaders.habits.mockResolvedValue([{ habit: { id: "habit-1", title: "Čitanje", kind: "binary" }, count: 1 }]);
  loaders.goals.mockResolvedValue([{ id: "goal-1", name: "Putovanje", balance: "500", targetAmount: "1000", currencyCode: "EUR", percentage: "50" }]);
  loaders.tasks.mockResolvedValue([{ id: "task-1", title: "Važan zadatak", actionAt: null, actionEndAt: null, dueAt: null, priority: "Q1 - hitno i bitno" }]);
  loaders.calendar.mockResolvedValue({ plan: [{ id: "task:1", title: "Rad na projektu", startsAt: "2026-09-26T08:00:00Z", href: "/tasks/1", source: "task", allDay: false }], calendarError: null });
});
function renderStream(node: ReactNode): Promise<string> {
  return new Promise((resolve, reject) => {
    const output = new PassThrough();
    let html = "";
    output.on("data", (chunk) => { html += String(chunk); });
    output.on("end", () => resolve(html));
    const stream = renderToPipeableStream(node, { onAllReady() { stream.pipe(output); }, onError: reject });
  });
}
it("shows only main sections in the sidebar", () => {
  const html = renderToStaticMarkup(createElement(NavTree));
  for (const href of ["/task-manager", "/finance", "/physical", "/routines", "/habits", "/goals", "/notes", "/meals", "/travels", "/podcasts"]) expect(html).toContain(`href="${href}"`);
  expect(html).not.toContain("aria-expanded=");
});
it("shows the date without a quick-add menu above the dashboard panels", async () => {
  const html = await renderStream(createElement(Home));
  const header = html.match(/<header\b[^>]*>[\s\S]*?<\/header>/)?.[0];
  expect(header).toContain(">Danas</h1>");
  expect(header).toMatch(/<time\b/i);
  expect(header).not.toContain("Dodaj");
  for (const copy of ["Čitanje", "Putovanje", "Rad na projektu", "Prioritetni zadaci", "Pomeri termin", "Završi"]) expect(html).toContain(copy);
  expect(html).toMatch(/datetime="2026-09-26T08:00:00Z"/i);
  expect(html).not.toContain("Danas biram");
  expect(html.indexOf('aria-label="Prioritetni zadaci"')).toBeLessThan(html.indexOf('aria-label="Današnji plan"'));
  expect(html.indexOf('aria-label="Današnji plan"')).toBeLessThan(html.indexOf('aria-label="Navike"'));
  expect(html).toContain('href="/finance/goals"');
  expect(html).toContain('aria-label="Označi naviku: Čitanje"');
});
it("shows today's routines as a panel with times and links, without the guide", async () => {
  loaders.routines.mockResolvedValue({ today: { entries: [
    { id: "first", period: "Jutro", plan: { title: "Mirno jutro", time: "07:00", steps: [{}, {}] },
      startedAt: new Date("2026-12-24T06:12:00Z"), results: [{ status: "done" }] },
    { id: "second", period: "Veče", plan: { title: "Priprema za san", time: "21:00", steps: [{}] },
      startedAt: null, results: [] },
  ] } });
  const html = await renderStream(createElement(Home));
  const panel = html.match(/<section\b[^>]*aria-label="Rutine"[^>]*>[\s\S]*?<\/section>/)?.[0];
  expect(panel).toContain("today-panel");
  expect(panel).toContain(">Rutine</h2>");
  expect(panel).toContain('href="/routines"');
  for (const text of ["Mirno jutro", "07:12", "1/2", "Priprema za san", "21:00", 'href="/routines/guide?routine=second"']) {
    expect(panel).toContain(text);
  }
  expect(html).not.toContain("Vodič kroz rutine");
  expect(html.indexOf('aria-label="Današnji plan"')).toBeLessThan(html.indexOf('aria-label="Rutine"'));
});
it("streams usable task, habit and goal content before the calendar resolves", async () => {
  let release!: (value: { plan: []; calendarError: null }) => void;
  loaders.calendar.mockReturnValue(new Promise((resolve) => { release = resolve; }));
  const output = new PassThrough();
  let html = "";
  let stream: ReturnType<typeof renderToPipeableStream>;
  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => { stream.abort(); reject(new Error("Other panels waited for calendar")); }, 1000);
    output.on("data", (chunk) => {
      html += String(chunk);
      if (["Važan zadatak", "Čitanje", "Putovanje"].every((text) => html.includes(text))) {
        clearTimeout(timeout);
        resolve();
      }
    });
    stream = renderToPipeableStream(createElement(Home), { onShellReady() { stream.pipe(output); }, onError: reject });
  });
  expect(html).toContain('aria-busy="true"');
  expect(html).toContain(">Danas</h1>");
  const completed = new Promise<void>((resolve) => output.on("end", resolve));
  release({ plan: [], calendarError: null });
  await completed;
});
it("shows useful empty states without invented values", async () => {
  loaders.habits.mockResolvedValue([]); loaders.goals.mockResolvedValue([]); loaders.tasks.mockResolvedValue([]); loaders.calendar.mockResolvedValue({ plan: [], calendarError: null });
  const html = await renderStream(createElement(Home));
  expect(html).toContain("Još nema navika za danas");
  expect(html).toContain("Još nema aktivnih finansijskih ciljeva");
  expect(html).toContain("Nema zakazanih termina za danas.");
  expect(html).toContain("Nema rutina za danas.");
  expect(html).toContain('aria-label="Vidi sve: Rutine"');
  expect(html).not.toContain("Čitanje");
});
it("contains panel failures and keeps the remaining sections usable", async () => {
  loaders.routines.mockRejectedValue(new Error("routine data unavailable"));
  loaders.habits.mockRejectedValue(new Error("database unavailable"));
  loaders.calendar.mockResolvedValue({ plan: [], calendarError: "offline" });
  const html = await renderStream(createElement(Home));
  expect(html).toContain("Podaci trenutno nisu dostupni");
  expect(html).toContain('aria-label="Vidi sve: Rutine"');
  expect(html).toContain("Google kalendar trenutno nije dostupan");
  expect(html).toContain("Važan zadatak");
  expect(html).toContain("Putovanje");
});
