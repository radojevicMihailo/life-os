import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { GET } from "./route";

let directory: string | undefined;
afterEach(async () => {
  vi.unstubAllEnvs();
  if (directory) await rm(directory, { recursive: true, force: true });
});

it("downloads the provisioned signed shortcut privately without altering its bytes", async () => {
  directory = await mkdtemp(join(tmpdir(), "life-os-shortcut-test-"));
  const path = join(directory, "expense.shortcut");
  const bytes = Buffer.from([0x41, 0x45, 0x41, 0x31, 0, 0xff, 0x80]);
  await writeFile(path, bytes);
  vi.stubEnv("FINANCE_SHORTCUT_FILE", path);
  const response = await GET();
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toBe("application/x-apple-shortcut");
  expect(response.headers.get("content-disposition")).toContain("Dodaj-trosak.shortcut");
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(Buffer.from(await response.arrayBuffer())).toEqual(bytes);
});

it("returns a controlled unavailable response when the shortcut is not provisioned", async () => {
  vi.stubEnv("FINANCE_SHORTCUT_FILE", "/nonexistent/life-os-shortcut.shortcut");
  const response = await GET();
  expect(response.status).toBe(503);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(await response.json()).toEqual({ error: "shortcut_not_configured" });
});
