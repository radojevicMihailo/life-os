import "server-only";
import { eq } from "drizzle-orm";
import type { DbTransaction } from "@/db";
import { meal, mealItem, mealTemplate, mealTemplateItem } from "@/db/schema/meals";

export async function logMealTemplate(tx: DbTransaction, templateId: string, date: string): Promise<{ error: string } | { mealId: string }> {
  const t = await tx
    .select()
    .from(mealTemplate)
    .where(eq(mealTemplate.id, templateId))
    .limit(1);
  if (!t[0]) return { error: "Šablon nije pronađen." };
  const items = await tx
    .select()
    .from(mealTemplateItem)
    .where(eq(mealTemplateItem.templateId, templateId));
  if (items.length === 0) return { error: "Šablon je prazan." };

  const [m] = await tx
    .insert(meal)
    .values({ date, name: t[0].name })
    .returning({ id: meal.id });
  await tx.insert(mealItem).values(
    items.map((it) => ({
      mealId: m.id,
      foodId: it.foodId,
      foodNameSnapshot: it.foodNameSnapshot,
      kcalPer100gSnapshot: it.kcalPer100gSnapshot,
      proteinSnapshot: it.proteinSnapshot,
      carbsSnapshot: it.carbsSnapshot,
      fatSnapshot: it.fatSnapshot,
      grams: it.grams,
      sortOrder: it.sortOrder,
    })),
  );
  return { mealId: m.id };
}
