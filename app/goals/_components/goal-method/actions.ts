"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { db } from "@/db";
import { goalMethodEntry } from "@/db/schema/goal-method";
import { ACCESS_COOKIE_NAME, configuredAccessPassword, verifyAccessSession } from "@/lib/access";
import { planEntrySchema } from "./plan";

export async function savePlanEntry(input: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const password = configuredAccessPassword();
  if (!password || !verifyAccessSession((await cookies()).get(ACCESS_COOKIE_NAME)?.value, password)) {
    return { ok: false, error: "Prijavi se ponovo da izmeniš plan." };
  }

  const parsed = planEntrySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Proveri unos." };
  const { year, slot, entry } = parsed.data;

  try {
    if (entry) {
      await db.insert(goalMethodEntry).values({ year, slot, ...entry }).onConflictDoUpdate({
        target: [goalMethodEntry.year, goalMethodEntry.slot],
        set: entry,
      });
    } else {
      await db.delete(goalMethodEntry).where(and(eq(goalMethodEntry.year, year), eq(goalMethodEntry.slot, slot)));
    }
  } catch {
    return { ok: false, error: "Izmena nije sačuvana. Pokušaj ponovo." };
  }

  revalidatePath("/goals/1-6-4");
  return { ok: true };
}
