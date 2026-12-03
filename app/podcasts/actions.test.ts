import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { deletePodcastLink, deletePodcastList, savePodcastLink, savePodcastList } from "./_actions/podcasts";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(() => vi.stubEnv("LIFE_OS_ACCESS_PASSWORD", "podcasts-unit-test-access-password"));
afterEach(() => vi.unstubAllEnvs());

it("requires a valid session for every podcast mutation", async () => {
  const id = "30ef225d-eb1d-4736-8ec0-75f139e1d0d7";
  for (const result of await Promise.all([
    savePodcastList({ name: "Za šetnju" }),
    savePodcastList({ id, name: "Preimenovano" }),
    savePodcastLink({ listId: id, title: "Epizoda", url: "https://example.com/episode" }),
    savePodcastLink({ id, listId: id, title: "Izmenjeno", url: "https://example.com/episode" }),
    deletePodcastList(id),
    deletePodcastLink(id),
  ])) {
    expect(result).toEqual({ ok: false, error: "Prijavi se ponovo da izmeniš podkaste." });
  }
});

it("returns validation errors instead of throwing for malformed action input", async () => {
  expect(await savePodcastList({ name: " " })).toEqual({ ok: false, error: "Unesi naziv liste." });
  expect(await savePodcastLink({ listId: "30ef225d-eb1d-4736-8ec0-75f139e1d0d7", title: "Epizoda", url: "/relative-url" })).toMatchObject({ ok: false, error: expect.any(String) });
  expect(await deletePodcastList("invalid")).toEqual({ ok: false, error: "Neispravna lista." });
  expect(await deletePodcastLink("invalid")).toEqual({ ok: false, error: "Neispravan link." });
});
