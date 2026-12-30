import { revalidatePath } from "next/cache";

export function revalidateHabitRoutes(opts?: { habitId?: string }) {
  revalidatePath("/");
  revalidatePath("/habits");
  revalidatePath("/habits/manage");
  revalidatePath("/routines/edit");
  revalidatePath("/routines/guide");
  if (opts?.habitId) revalidatePath(`/habits/${opts.habitId}/edit`);
}
