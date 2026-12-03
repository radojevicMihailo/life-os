import { expect, test } from "@playwright/test";

test.use({
  baseURL: process.env.LIFE_OS_E2E_URL ?? "http://127.0.0.1:3210",
  channel: process.env.LIFE_OS_E2E_CHANNEL || undefined,
  viewport: { width: 390, height: 844 },
});

test("plans and tracks the 1–6–4 entries separately for each year", async ({ page }) => {
  await page.goto("/access");
  await page.getByLabel("Lozinka").fill(process.env.LIFE_OS_E2E_PASSWORD ?? "life-os-disposable-smoke-password-2026");
  await page.getByRole("button", { name: "Prijavi se" }).click();
  await expect(page).toHaveURL("/");

  await page.goto("/goals");
  const sections = page.getByRole("navigation", { name: "Podsekcije: Ciljevi" });
  const overview = sections.getByRole("link", { name: "Pregled" });
  const method = sections.getByRole("link", { name: "Metod 1–6–4" });
  const planner = page.getByRole("region", { name: "Metod 1–6–4" });
  await expect(overview).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Ciljevi", level: 1 })).toBeVisible();
  await expect(planner).toHaveCount(0);
  await method.click();
  await expect(page).toHaveURL("/goals/1-6-4");
  await expect(method).toHaveAttribute("aria-current", "page");
  await expect(planner).toBeVisible();
  await overview.click();
  await expect(page).toHaveURL("/goals");
  await expect(planner).toHaveCount(0);

  await page.goto("/goals/1-6-4?year=2098");

  const misogi = page.getByRole("region", { name: "1 Misogi" });
  const adventures = page.getByRole("region", { name: "6 mini avantura" });
  const habits = page.getByRole("region", { name: "4 nove navike" });
  await expect(misogi.getByRole("listitem")).toHaveCount(1);
  await expect(adventures.getByRole("listitem")).toHaveCount(6);
  await expect(habits.getByRole("listitem")).toHaveCount(4);

  const dialog = page.getByRole("dialog");
  await misogi.getByRole("button", { name: "Dodaj Misogi" }).click();
  await dialog.getByLabel("Naziv").fill("Biciklom do mora");
  await dialog.getByLabel("Datum").fill("2098-09-12");
  await dialog.getByRole("button", { name: "Sačuvaj" }).click();
  await expect(misogi.getByText("Biciklom do mora")).toBeVisible();

  await adventures.getByRole("button", { name: "Dodaj avanturu za januar i februar" }).click();
  await dialog.getByLabel("Naziv").fill("Noćno posmatranje neba");
  await dialog.getByRole("button", { name: "Sačuvaj" }).click();
  await expect(adventures.getByText("Noćno posmatranje neba")).toBeVisible();

  await habits.getByRole("button", { name: "Dodaj naviku za 1. kvartal" }).click();
  await dialog.getByLabel("Naziv").fill("Čitanje svako jutro");
  await dialog.getByLabel("Usvojena").check();
  await dialog.getByRole("button", { name: "Sačuvaj" }).click();
  await expect(habits.getByText("Usvojena", { exact: true })).toBeVisible();

  await planner.getByRole("link", { name: "Sledeća godina" }).click();
  await expect(page).toHaveURL("/goals/1-6-4?year=2099");
  await expect(misogi.getByText("Biciklom do mora")).toHaveCount(0);
  await planner.getByRole("link", { name: "Prethodna godina" }).click();
  await expect(page).toHaveURL("/goals/1-6-4?year=2098");
  await page.reload();
  await expect(misogi.locator("time")).toHaveAttribute("datetime", "2098-09-12");
  await expect(adventures.getByText("Noćno posmatranje neba")).toBeVisible();
  await expect(habits.getByText("Usvojena", { exact: true })).toBeVisible();
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  }

  const editMisogi = misogi.getByRole("button", { name: "Izmeni Misogi" });
  await editMisogi.click();
  await dialog.getByLabel("Naziv").fill("   ");
  await dialog.getByRole("button", { name: "Sačuvaj" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Unesi naziv.");
  await dialog.getByLabel("Naziv").fill("Biciklom do Jadrana");
  await dialog.getByLabel("Završeno").check();
  await dialog.getByRole("button", { name: "Sačuvaj" }).click();
  await expect(misogi.getByText("Biciklom do Jadrana")).toBeVisible();
  await page.reload();
  await expect(misogi.getByText("Biciklom do mora")).toHaveCount(0);
  await expect(misogi.getByText("Biciklom do Jadrana")).toBeVisible();
  await expect(misogi.getByText("Završeno", { exact: true })).toBeVisible();

  await editMisogi.click();
  await dialog.getByRole("button", { name: "Ukloni unos" }).click();
  await expect(misogi.getByRole("button", { name: "Dodaj Misogi" })).toBeVisible();
  await page.reload();
  await expect(misogi.getByText("Biciklom do Jadrana")).toHaveCount(0);
  await expect(adventures.getByText("Noćno posmatranje neba")).toBeVisible();

  await adventures.getByRole("button", { name: "Izmeni avanturu za januar i februar" }).click();
  await dialog.getByRole("button", { name: "Ukloni unos" }).click();
  await expect(adventures.getByRole("button", { name: "Dodaj avanturu za januar i februar" })).toBeVisible();
  await habits.getByRole("button", { name: "Izmeni naviku za 1. kvartal" }).click();
  await dialog.getByRole("button", { name: "Ukloni unos" }).click();
  await expect(habits.getByRole("button", { name: "Dodaj naviku za 1. kvartal" })).toBeVisible();
});
