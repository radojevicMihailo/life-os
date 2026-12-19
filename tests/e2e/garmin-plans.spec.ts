import { expect, test } from "@playwright/test";

test.use({
  baseURL: process.env.LIFE_OS_E2E_URL ?? "http://localhost:3210",
  channel: process.env.LIFE_OS_E2E_CHANNEL || undefined,
  viewport: { width: 390, height: 844 },
});

const lap = { conditionTypeKey: "lap.button" };
const press = {
  stepType: { stepTypeKey: "interval" }, exerciseName: "LANDMINE_PRESS",
  weightUnit: { unitKey: "kilogram" }, endCondition: lap, description: "8 po ruci",
};
const rest = { stepType: { stepTypeKey: "rest" }, endCondition: lap };

function file(id: number, name: string, weight: number) {
  return { name: name + ".json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({
    workoutId: id, workoutName: name, sportType: { sportTypeKey: "strength_training" },
    workoutSegments: [{ workoutSteps: [{ ...press, weightValue: 20 }, rest, { ...press, weightValue: weight }, rest] }],
  })) };
}

test("reviews two Garmin plans, reopens them without results and updates only a selected import", async ({ page }) => {
  test.setTimeout(90000);
  const id = Date.now(), title = "Potisci " + id, second = "Ramena " + id;
  const open = async () => {
    await page.goto("/plans/workouts");
    await page.getByRole("link", { name: "Uvezi iz Garmina" }).click({ timeout: 6000 });
  };
  await page.goto("/access");
  await page.getByLabel("Lozinka").fill(process.env.LIFE_OS_E2E_PASSWORD ?? "life-os-disposable-smoke-password-2026");
  await page.getByRole("button", { name: "Prijavi se" }).click();
  await expect(page).toHaveURL("/", { timeout: 20000 });
  await open();
  const picker = page.locator('input[type="file"]');
  await picker.setInputFiles({ name: "greska.json", mimeType: "application/json", buffer: Buffer.from("{") });
  await expect(page.getByRole("alert").filter({ hasText: "greska.json" })).toBeVisible();
  await picker.setInputFiles([file(id, title, 25), file(id + 1, second, 22)]);
  await expect(page.getByText("Landmine Press", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/8 po ruci/).first()).toBeVisible();
  await expect(page.getByText(/25 kg/).first()).toBeVisible();
  await expect(page.getByText(/25 kg/).first()).toBeInViewport({ ratio: 0.8 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  const save = page.getByRole("button", { name: /Sačuvaj planove/ });
  await save.click();
  await expect(page).toHaveURL("/plans/workouts", { timeout: 15000 });
  await expect(page.getByText(second, { exact: true })).toBeVisible();
  const plan = page.getByRole("link", { name: new RegExp(title) });
  await plan.click();
  await expect(page.getByText(/25 kg/).first()).toBeVisible();
  await expect(page.getByText(/pauza.*LAP/i).first()).toBeVisible();
  await page.getByText("Uredi plan", { exact: true }).click();
  const blockEditor = page.locator("[data-block]");
  await blockEditor.getByText(/25 kg/).click();
  await blockEditor.getByLabel(/Planirana težina/).last().fill("27,5");
  await page.getByRole("button", { name: "Sačuvaj šablon" }).click();
  await expect(page).toHaveURL("/plans/workouts");
  await plan.click();
  await expect(page.getByText(/27,5 kg/).first()).toBeVisible();
  await open();
  await picker.setInputFiles(file(id, title, 30));
  await expect(page.getByText(/30 kg/).first()).toBeVisible();
  await expect(save).toBeDisabled();
  await page.getByRole("checkbox", { name: /Ažuriraj/ }).check();
  await save.click();
  await expect(page).toHaveURL("/plans/workouts");
  await expect(plan).toHaveCount(1);
  await plan.click();
  await expect(page.getByText(/30 kg/).first()).toBeVisible();
  await page.getByRole("link", { name: "Zabeleži iz plana" }).click();
  await page.getByRole("button", { name: "Učitaj trening" }).click();
  const block = page.locator("[data-block]");
  await expect(block).toHaveCount(1);
  await expect(block.getByText(/30 kg/).first()).toBeVisible();
  await expect(block.getByLabel(/Težina.*kg/).first()).toHaveValue("");
  await expect(block.getByLabel("Ponavljanja", { exact: true })).toHaveCount(2);
});
