"use server";

import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect, RedirectType } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { podcastLists, podcastLinks } from "@/db/schema/podcasts";
import { ACCESS_COOKIE_NAME, configuredAccessPassword, verifyAccessSession } from "@/lib/access";
import { podcastListSchema, podcastLinkSchema } from "@/lib/validation/podcasts";

type ActionResult = { ok: true; id: string } | { ok: false; error: string };

async function mutate(operation: () => Promise<{ id: string }[]>): Promise<ActionResult> {
  const password = configuredAccessPassword();
  if (!password || !verifyAccessSession((await cookies()).get(ACCESS_COOKIE_NAME)?.value, password)) {
    return { ok: false, error: "Prijavi se ponovo da izmeniš podkaste." };
  }
  let rows;
  try {
    rows = await operation();
    if (rows.length === 0) return { ok: false, error: "Lista ili link više ne postoji. Osveži stranicu." };
  } catch {
    return { ok: false, error: "Izmena nije sačuvana. Pokušaj ponovo; ako je lista obrisana, osveži stranicu." };
  }
  revalidatePath("/podcasts");
  return { ok: true, id: rows[0].id };
}

export async function savePodcastList(input: unknown): Promise<ActionResult> {
  const parsed = podcastListSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Proveri podatke." };
  const { id, name } = parsed.data;
  const result = await mutate(() => id
    ? db.update(podcastLists).set({ name }).where(eq(podcastLists.id, id)).returning({ id: podcastLists.id })
    : db.insert(podcastLists).values({ name }).returning({ id: podcastLists.id }));
  if (result.ok && !id) redirect(`/podcasts?lista=${result.id}`);
  return result;
}

export async function deletePodcastList(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Neispravna lista." };
  const result = await mutate(() => db.delete(podcastLists).where(eq(podcastLists.id, id)).returning({ id: podcastLists.id }));
  if (result.ok) redirect("/podcasts", RedirectType.replace);
  return result;
}

export async function savePodcastLink(input: unknown): Promise<ActionResult> {
  const parsed = podcastLinkSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Proveri podatke." };
  const { id, ...values } = parsed.data;
  return mutate(() => id
    ? db.update(podcastLinks).set(values).where(eq(podcastLinks.id, id)).returning({ id: podcastLinks.id })
    : db.insert(podcastLinks).values(values).returning({ id: podcastLinks.id }));
}

export async function deletePodcastLink(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Neispravan link." };
  return mutate(() => db.delete(podcastLinks).where(eq(podcastLinks.id, id)).returning({ id: podcastLinks.id }));
}
