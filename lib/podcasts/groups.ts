import type { PodcastLink } from "./types";

type Item = {
  link: PodcastLink;
  title: string;
  duration?: string;
  song?: boolean;
};

export type PodcastGroup = {
  number?: string;
  topic?: string;
  items: Item[];
};

// The curated lists use "01 · topic · title (m:ss)" followed by "01 · Pesma · …".
// Never infer a pair from position alone, since users can edit or delete either link.
export function groupPodcastLinks(links: PodcastLink[]): PodcastGroup[] {
  const groups: PodcastGroup[] = [];
  for (const link of links) {
    const parts = /^(\d{2}|Bonus) · (.+?) · (.+) \((\d+:[0-5]\d)\)$/.exec(link.title);
    if (!parts) {
      groups.push({ items: [{ link, title: link.title }] });
      continue;
    }
    const [, number, topic, title, duration] = parts;
    const song = topic === "Pesma";
    const item = { link, title, duration, song };
    const previous = groups.at(-1);
    if (song && number !== "Bonus" && previous?.number === number && previous.items.length === 1 && !previous.items[0].song) {
      previous.items.push(item);
    } else {
      groups.push({ number, topic, items: [item] });
    }
  }
  return groups;
}
