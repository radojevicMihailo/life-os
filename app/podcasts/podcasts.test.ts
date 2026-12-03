import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { PodcastsWorkspace } from "./_components/PodcastsWorkspace";

vi.mock("./_actions/podcasts", () => ({ savePodcastList: vi.fn(), deletePodcastList: vi.fn(), savePodcastLink: vi.fn(), deletePodcastLink: vi.fn() }));

it("offers list creation when nothing is saved", () => {
  const html = renderToStaticMarkup(createElement(PodcastsWorkspace, { lists: [] }));
  expect(html).toContain("Još nema lista");
  expect(html).toContain("Napravi listu");
});

it("groups saved episodes by list and opens their original URL safely in a new tab", () => {
  const html = renderToStaticMarkup(createElement(PodcastsWorkspace, { lists: [
    { id: "list-1", name: "Za šetnju", links: [{ id: "episode-1", listId: "list-1", title: "Razgovor o nauci", url: "https://open.spotify.com/episode/123?si=abc" }] },
    { id: "list-2", name: "Za vikend", links: [] },
  ] }));
  expect(html).toContain("Za šetnju");
  expect(html).toContain("Za vikend");
  expect(html).toContain("Razgovor o nauci");
  expect(html).toContain('href="https://open.spotify.com/episode/123?si=abc"');
  expect(html).toContain('target="_blank"');
  expect(html).toContain('rel="noopener noreferrer"');
  expect(html).toContain("open.spotify.com");
  expect(html).toContain("Ova lista je prazna");
});
