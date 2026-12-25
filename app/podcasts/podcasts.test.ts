import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { groupPodcastLinks } from "@/lib/podcasts/groups";
import { PodcastListView, PodcastsWorkspace } from "./_components/PodcastsWorkspace";

vi.mock("./_actions/podcasts", () => ({ savePodcastList: vi.fn(), deletePodcastList: vi.fn(), savePodcastLink: vi.fn(), deletePodcastLink: vi.fn() }));

it("offers list creation when nothing is saved", () => {
  const html = renderToStaticMarkup(createElement(PodcastsWorkspace, { lists: [] }));
  expect(html).toContain("Još nema lista");
  expect(html).toContain("Napravi listu");
});

it("shows only searchable list summaries until a list is chosen", () => {
  const html = renderToStaticMarkup(createElement(PodcastsWorkspace, { lists: [
    { id: "list-1", name: "Za šetnju", linkCount: 15 },
    { id: "list-2", name: "Za vikend", linkCount: 0 },
  ] }));
  expect(html).toContain("Pretraži liste");
  expect(html).toContain("Za šetnju");
  expect(html).toContain('href="/podcasts?lista=list-1"');
  expect(html).toContain("15 linkova");
  expect(html).toContain("Za vikend");
  expect(html).not.toContain("Ova lista je prazna");
  expect(html).not.toContain('target="_blank"');
});

const episode = { id: "e1", listId: "l", title: "01 · Za šetnju · Govornik — Tema (12:05)", url: "https://open.spotify.com/episode/123?si=abc" };
const song = { id: "s1", listId: "l", title: "01 · Pesma · Izvođač — Pesma (3:40)", url: "https://open.spotify.com/track/123" };
const other = { id: "e2", listId: "l", title: "Razgovor o nauci", url: "https://example.com/episode" };

it("preserves both original links in a pair and supports manually added links", () => {
  const list = { id: "l", name: "Za vikend", links: [episode, song, other] };
  const html = renderToStaticMarkup(createElement(PodcastListView, { list }));
  expect(html).toContain('href="/podcasts"');
  for (const link of list.links) expect(html).toContain(`href="${link.url}"`);
  expect(html.match(/target="_blank"/g)).toHaveLength(3);
  expect(html.match(/rel="noopener noreferrer"/g)).toHaveLength(3);
  expect(html).toContain("example.com");
  expect(html).toContain("Razgovor o nauci");
  expect(html).toContain("12:05");
  expect(html).toContain("3:40");
});

it("groups only adjacent matching pairs and keeps standalone items in their original order", () => {
  const bonus = { ...other, id: "bonus", title: "Bonus · Za dužu šetnju · Epizoda (30:00)" };
  const different = { ...song, id: "s2", title: song.title.replace("01", "02") };
  const groups = groupPodcastLinks([episode, song, bonus, other, different]);
  expect(groups.map(g => g.items.map(item => item.link.id))).toEqual([["e1", "s1"], ["bonus"], ["e2"], ["s2"]]);
  expect(groupPodcastLinks([episode, different])).toHaveLength(2);
  expect(groupPodcastLinks([episode, other, song])).toHaveLength(3);
  expect(groupPodcastLinks([song, song])).toHaveLength(2);
});
