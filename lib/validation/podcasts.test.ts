import { describe, expect, it } from "vitest";
import { podcastListSchema, podcastLinkSchema } from "./podcasts";

describe("podcast inputs", () => {
  it("requires a meaningful list name", () => {
    expect(podcastListSchema.safeParse({ name: "   " }).success).toBe(false);
    expect(podcastListSchema.parse({ name: "  Za šetnju  " }).name).toBe("Za šetnju");
  });

  it("preserves external episode URLs and trims pasted whitespace", () => {
    expect(podcastLinkSchema.parse({
      listId: "30ef225d-eb1d-4736-8ec0-75f139e1d0d7",
      title: "  Nova epizoda  ",
      url: " https://open.spotify.com/episode/123?si=abc&t=60 ",
    })).toEqual({
      listId: "30ef225d-eb1d-4736-8ec0-75f139e1d0d7",
      title: "Nova epizoda",
      url: "https://open.spotify.com/episode/123?si=abc&t=60",
    });
  });

  it.each(["javascript:alert(1)", "data:text/html,test", "file:///tmp/audio", "spotify:episode:123", "/podcasts", "not-a-url", "https://user:secret@example.com/show"])("rejects unsafe or non-web links: %s", (url) => {
    expect(podcastLinkSchema.safeParse({ listId: "30ef225d-eb1d-4736-8ec0-75f139e1d0d7", title: "Epizoda", url }).success).toBe(false);
  });

  it("rejects missing titles and invalid list IDs", () => {
    expect(podcastLinkSchema.safeParse({ listId: "unknown", title: "Epizoda", url: "https://example.com" }).success).toBe(false);
    expect(podcastLinkSchema.safeParse({ listId: "30ef225d-eb1d-4736-8ec0-75f139e1d0d7", title: " ", url: "https://example.com" }).success).toBe(false);
  });
});
