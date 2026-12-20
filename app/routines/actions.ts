"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { ACCESS_COOKIE_NAME, configuredAccessPassword, verifyAccessSession } from "@/lib/access";
import { commandSchema, type RoutineCommand } from "@/lib/routines/model";
import { RoutineError } from "@/lib/routines/progress";
import { applyRoutineCommand } from "@/lib/routines/store";
import { revalidateTaskRoutes } from "@/app/(tasks)/_actions/_revalidate";
import { revalidateMealRoutes } from "@/app/meals/_actions/_revalidate";
import { revalidateHabitRoutes } from "@/app/habits/_actions/_revalidate";

export async function changeRoutine(input: RoutineCommand) {
  const password = configuredAccessPassword();
  if (!password || !verifyAccessSession((await cookies()).get(ACCESS_COOKIE_NAME)?.value, password)) {
    return { error: "Prijavi se ponovo." };
  }
  const parsed = commandSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Proveri unesene podatke." };
  try {
    const step = await applyRoutineCommand(parsed.data);
    if (step?.ref && step.kind === "task") revalidateTaskRoutes({ taskId: step.ref });
    if (step?.ref && step.kind === "habit") revalidateHabitRoutes({ habitId: step.ref });
    if (step?.kind === "meal" && "day" in input) revalidateMealRoutes({ date: input.day });
  } catch (error) {
    if (error instanceof RoutineError) return { error: error.message };
    console.error("[routines] Upis nije uspeo", error instanceof Error ? error.name : "unknown");
    return { error: "Čuvanje nije uspelo. Pokušaj ponovo." };
  }
  revalidatePath("/");
  revalidatePath("/routines", "layout");
  return { error: null };
}
