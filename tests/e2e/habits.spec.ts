import { expect, test } from "@playwright/test";

test.use({
  baseURL: process.env.LIFE_OS_E2E_URL ?? "http://127.0.0.1:3210",
  channel: process.env.LIFE_OS_E2E_CHANNEL || undefined,
  viewport: { width: 390, height: 844 },
});

test.beforeEach(async ({ page }) => {
  await page.goto("/access");
  await page.getByLabel("Lozinka").fill(process.env.LIFE_OS_E2E_PASSWORD ?? "life-os-disposable-smoke-password-2026");
  await page.getByRole("button", { name: "Prijavi se" }).click();
  await expect(page).toHaveURL("/");
});

test("collects paused habits, activates one, preserves today's log through pause, finish and reactivation", async ({ page }) => {
  test.setTimeout(60000);
  const id = Date.now();
  const walk = "Šetnja " + id;
  const read = "Čitanje " + id;
  const main = page.getByRole("main");
  const list = main.getByRole("link", { name: "Sve navike", exact: true });
  const title = page.getByLabel("Brzo dodavanje");
  const status = (name: string) => page.getByLabel("Status navike: " + name);
  const toggle = main.getByRole("checkbox", { name: "Označi naviku: " + walk });
  await page.goto("/habits");
  await list.click();
  await expect(page.getByLabel("Početni status")).toHaveValue("paused");
  for (const name of [walk, read]) {
    await title.fill(name);
    await title.press("Enter");
    await expect(status(name)).toHaveValue("paused");
    await expect(title).toHaveValue("");
  }
  await page.getByLabel("Pretraži navike").fill(walk);
  await expect(status(read)).toHaveCount(0);
  await status(walk).selectOption("active");
  await expect(status(walk)).toHaveValue("active");
  await page.getByLabel("Pretraži navike").clear();
  await main.getByRole("button", { name: /^Aktivne / }).click();
  await expect(status(read)).toHaveCount(0);
  await expect(status(walk)).toBeVisible();
  await main.getByRole("link", { name: "Navike", exact: true }).click();
  await expect(main.getByText(read, { exact: true })).toHaveCount(0);
  await toggle.check();
  await expect(toggle).toBeEnabled();
  const stale = await page.context().newPage();
  await stale.goto("/habits");
  const oldToggle = stale.getByRole("checkbox", { name: "Označi naviku: " + walk });
  await expect(oldToggle).toBeChecked();
  await list.click();
  await status(walk).selectOption("paused");
  await expect(status(walk)).toHaveValue("paused");
  await page.reload();
  await expect(status(walk)).toHaveValue("paused");
  await oldToggle.click();
  await expect(stale.getByRole("main")).toContainText("Navika nije aktivna za ovaj datum");
  await expect(oldToggle).toBeChecked();
  await stale.close();
  await page.goto("/");
  await expect(main.getByRole("region", { name: "Navike" })).toBeVisible();
  await expect(toggle).toHaveCount(0);
  await page.goto("/habits/manage");
  await status(walk).selectOption("completed");
  await expect(status(walk)).toHaveValue("completed");
  await page.goto("/habits");
  await expect(page.locator('[aria-labelledby="completed-habits"]').getByText(walk)).toBeVisible();
  await expect(toggle).toHaveCount(0);
  await list.click();
  await status(walk).selectOption("active");
  await expect(status(walk)).toHaveValue("active");
  await page.goto("/");
  await expect(toggle).toBeChecked();
});

test("a paused habit cannot be logged from a linked routine and the link works when resumed", async ({ page }) => {
  test.setTimeout(60000);
  const name = "Odmor " + Date.now();
  const status = page.getByLabel("Status navike: " + name);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.goto("/habits/manage");
  await page.getByRole("link", { name: "Nova navika" }).click();
  await page.getByLabel("Naslov", { exact: true }).fill(name);
  await page.getByLabel("Status navike", { exact: true }).selectOption("paused");
  await button("Kreiraj naviku").click();
  await expect(status).toHaveValue("paused");
  await page.getByRole("link", { name, exact: true }).click();
  await page.getByLabel("Status navike", { exact: true }).selectOption("active");
  await button("Sačuvaj").click();
  await expect(status).toHaveValue("active");
  await page.goto("/routines/edit");
  await page.getByLabel("Naziv rutine").fill(name);
  await page.getByLabel("Deo dana").fill(name);
  await button("Dodaj naviku").click();
  await page.getByRole("menuitem", { name }).click();
  await button("Sačuvaj rutinu").click();
  await page.getByRole("article", { name }).getByRole("link", { name: "Otvori vodič" }).click();
  await button("Pokreni rutinu").click();
  const done = button("Gotovo i upiši naviku");
  await expect(done).toBeEnabled();
  const guide = page.url();
  await page.goto("/habits/manage");
  await status.selectOption("paused");
  await expect(status).toHaveValue("paused");
  await page.goto(guide);
  await expect(done).toBeDisabled();
  await expect(button("Preskoči")).toBeEnabled();
  await page.goto("/routines/edit");
  await button("Dodaj naviku").click();
  await expect(page.getByRole("menu")).toBeVisible();
  await expect(page.getByRole("menuitem", { name })).toHaveCount(0);
  await page.goto("/habits/manage");
  await status.selectOption("active");
  await expect(status).toHaveValue("active");
  await page.goto(guide);
  await done.click();
  await expect(page.getByRole("heading", { name: "Kraj rutine" })).toBeVisible();
  await page.goto("/habits");
  await expect(page.getByRole("checkbox", { name: "Označi naviku: " + name })).toBeChecked();
});
