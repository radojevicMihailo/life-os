import { asc } from "drizzle-orm";
import { db } from "@/db";
import { podcastLists, podcastLinks } from "@/db/schema/podcasts";
import { PageHeader } from "@/components/page-header";
import type { PodcastLink } from "@/lib/podcasts/types";
import { PodcastsWorkspace } from "./_components/PodcastsWorkspace";

export const dynamic = "force-dynamic";

export default async function PodcastsPage() {
  const [lists, links] = await Promise.all([
    db.select().from(podcastLists).orderBy(asc(podcastLists.createdAt), asc(podcastLists.id)),
    db.select().from(podcastLinks).orderBy(asc(podcastLinks.createdAt), asc(podcastLinks.id)),
  ]);
  const byList = new Map<string, PodcastLink[]>();
  for (const link of links) {
    const group = byList.get(link.listId) ?? [];
    group.push(link);
    byList.set(link.listId, group);
  }
  return <div className="space-y-6">
    <PageHeader title="Podkasti" description="Sačuvaj podkaste i epizode za kasnije. Otvori link i slušaj na izvornoj platformi." />
    <PodcastsWorkspace lists={lists.map((list) => ({ id: list.id, name: list.name, links: byList.get(list.id) ?? [] }))} />
  </div>;
}
