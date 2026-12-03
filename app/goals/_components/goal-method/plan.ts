import { z } from "zod";

export const minPlanYear = 1000;
export const maxPlanYear = 9999;
const planYearSchema = z.int().min(minPlanYear).max(maxPlanYear);

export function parsePlanYear(value: string | string[] | undefined) {
  if (typeof value !== "string" || !/^\d{4}$/.test(value)) return undefined;
  return planYearSchema.safeParse(Number(value)).data;
}

type PlanSlot = {
  id: number;
  period?: string;
  name: string;
};

type PlanSection = {
  id: string;
  title: string;
  description: string;
  kind: "challenge" | "adventure" | "habit";
  slots: PlanSlot[];
};

// Slot IDs are stored in the database. Keep each ID tied to its original period.
export const planSections: PlanSection[] = [
  {
    id: "misogi",
    title: "1 Misogi",
    description: "Izaberi jedan veliki izazov po kom želiš da pamtiš godinu.",
    kind: "challenge",
    slots: [{ id: 0, name: "Misogi" }],
  },
  {
    id: "avanture",
    title: "6 mini avantura",
    description: "Po Kevinovom pravilu, isplaniraj jedno iskustvo van rutine svaka dva meseca.",
    kind: "adventure",
    slots: [
      { id: 1, period: "Januar–februar", name: "avanturu za januar i februar" },
      { id: 2, period: "Mart–april", name: "avanturu za mart i april" },
      { id: 3, period: "Maj–jun", name: "avanturu za maj i jun" },
      { id: 4, period: "Jul–avgust", name: "avanturu za jul i avgust" },
      { id: 5, period: "Septembar–oktobar", name: "avanturu za septembar i oktobar" },
      { id: 6, period: "Novembar–decembar", name: "avanturu za novembar i decembar" },
    ],
  },
  {
    id: "navike",
    title: "4 nove navike",
    description: "Uvedi po jednu novu naviku svakog kvartala.",
    kind: "habit",
    slots: [
      { id: 7, period: "1. kvartal", name: "naviku za 1. kvartal" },
      { id: 8, period: "2. kvartal", name: "naviku za 2. kvartal" },
      { id: 9, period: "3. kvartal", name: "naviku za 3. kvartal" },
      { id: 10, period: "4. kvartal", name: "naviku za 4. kvartal" },
    ],
  },
];

export const planEntrySchema = z.object({
  year: planYearSchema,
  slot: z.int().min(0).max(10),
  entry: z.object({
    title: z.string().trim().min(1, "Unesi naziv.").max(500, "Naziv može imati najviše 500 znakova."),
    plannedDate: z.iso.date("Unesi ispravan datum.").nullable(),
    completed: z.boolean(),
  }).nullable(),
}).refine(({ year, entry }) => !entry?.plannedDate || entry.plannedDate.startsWith(`${year}-`), {
  message: "Datum mora pripadati izabranoj godini.",
}).refine(({ slot, entry }) => slot < 7 || !entry?.plannedDate, {
  message: "Navika se planira po kvartalu.",
});
