import { asc, count, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { podcastLists, podcastLinks } from "@/db/schema/podcasts";
import { PodcastListView, PodcastsWorkspace } from "./_components/PodcastsWorkspace";

export const dynamic = "force-dynamic";

export default async function PodcastsPage({
  searchParams,
}: {
  searchParams: Promise<{ lista?: string | string[] }>;
}) {
  const { lista } = await searchParams;
  if (lista !== undefined) {
    const id = z.uuid().safeParse(lista);
    if (!id.success) redirect("/podcasts");

    const [list] = await db.select().from(podcastLists).where(eq(podcastLists.id, id.data));
    if (!list) redirect("/podcasts");
    const links = await db.select().from(podcastLinks)
      .where(eq(podcastLinks.listId, list.id))
      .orderBy(asc(podcastLinks.createdAt), asc(podcastLinks.id));
    return <PodcastListView key={list.id} list={{ id: list.id, name: list.name, links }} />;
  }

  const lists = await db.select({
    id: podcastLists.id,
    name: podcastLists.name,
    linkCount: count(podcastLinks.id),
  }).from(podcastLists)
    .leftJoin(podcastLinks, eq(podcastLists.id, podcastLinks.listId))
    .groupBy(podcastLists.id)
    .orderBy(asc(podcastLists.createdAt), asc(podcastLists.id));

  return <PodcastsWorkspace lists={lists} />;
}
