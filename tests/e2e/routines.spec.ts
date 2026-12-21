import { expect, test, type Page } from "@playwright/test";

test.use({
  baseURL: process.env.LIFE_OS_E2E_URL ?? "http://127.0.0.1:3210",
  browserName: "chromium",
  channel: process.env.LIFE_OS_E2E_CHANNEL || undefined,
  viewport: { width: 390, height: 844 },
});

async function signIn(page: Page) {
  await page.goto("/access");
  await page.getByLabel("Lozinka").fill(process.env.LIFE_OS_E2E_PASSWORD ?? "life-os-disposable-smoke-password-2026");
  await page.getByRole("button", { name: "Prijavi se" }).click();
  await expect(page).toHaveURL("/");
}

async function openEditor(page: Page) {
  await page.goto("/routines/edit");
  await expect(page.getByRole("heading", { name: "Nova rutina" })).toBeVisible();
  // Wait for React to remove the hidden copy of the streamed form.
  await expect(page.getByLabel("Naziv rutine")).toHaveCount(1);
}

test("routine variants and today's progress survive edits, switches and reloads", async ({ page }) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  const suffix = String(Date.now()).slice(-6);
  const slot = "Početak dana " + suffix;
  const regular = "Standardno jutro " + suffix;
  const quick = "Brzo jutro " + suffix;
  const purpose = "Uspori.\nZapočni dan bez telefona.";
  const todayPurpose = "Danas je najvažnije da doručkujem na miru.";
  const purposeInput = page.getByLabel("Svrha rutine", { exact: true });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const card = (name: string) => page.getByRole("article", { name, exact: true });
  const option = (name: string) => page.getByRole("menuitem", { name, exact: true });
  const stepNames = page.getByLabel("Naziv koraka", { exact: true });
  const fits = async () => expect(await page.evaluate(() =>
    document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await signIn(page);
  await page.goto("/routines");
  await page.getByRole("link", { name: "Nova rutina" }).click();
  await page.getByRole("textbox", { name: "Naziv rutine" }).fill(regular);
  await page.getByLabel("Deo dana").fill(slot);
  await purposeInput.fill(purpose);
  await expect(page.getByLabel("Minuta", { exact: true })).toHaveValue("");
  await stepNames.first().fill("Popij vodu");
  await button("Dodaj korak").click();
  await stepNames.nth(1).fill("Prošetaj");
  await page.getByLabel("Opcioni korak").nth(1).check();
  await button("Dodaj korak").click();
  await stepNames.nth(2).fill("Doručkuj");
  await expect(page.getByLabel("Minuta", { exact: true }).nth(2)).toHaveValue("");
  await button("Pomeri korak 3 gore").click();
  await expect(stepNames.nth(1)).toHaveValue("Doručkuj");
  await fits();
  await page.screenshot({ path: test.info().outputPath("editor.png"), fullPage: true });
  await button("Sačuvaj rutinu").click();
  await expect(card(regular)).toContainText("Aktivna");
  await expect(card(regular)).not.toContainText(/\bmin\b/);
  await card(regular).getByText("Svrha rutine").click();
  await expect(card(regular).getByText(purpose)).toBeVisible();
  await button("Opcije za " + regular).click();
  await option("Dupliraj rutinu").click();
  await expect(purposeInput).toHaveValue(purpose);
  await page.getByRole("textbox", { name: "Naziv rutine" }).fill(quick);
  await button("Ukloni korak 3").click();
  await button("Sačuvaj kopiju").click();
  await expect(card(quick)).not.toContainText("Aktivna");
  await card(quick).getByText("Postavi kao aktivnu").click();
  await expect(card(quick)).toContainText("Aktivna");
  await expect(card(regular)).not.toContainText("Aktivna");
  await card(regular).getByText("Samo danas").click();
  await expect(card(regular)).toContainText("Izabrana za danas");
  await fits();
  await page.screenshot({ path: test.info().outputPath("variants.png"), fullPage: true });
  await card(regular).getByRole("link", { name: "Otvori vodič" }).click();
  const guide = page.getByRole("region", { name: "Vodič kroz rutine" });
  await expect(guide).toContainText(regular);
  await expect(guide.getByText(purpose)).toBeVisible();
  await expect(button("Samo obavezni")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("purpose.png") });
  await button("Pokreni rutinu").click();
  await expect(guide.getByRole("heading")).toHaveText("Popij vodu");
  await expect(guide).toContainText("Korak 1 od 3");
  await expect(guide).not.toContainText(/Još .*min|· (null |undefined )?min|\b0 min\b/);
  await button("Gotovo").click();
  await expect(guide.getByRole("heading")).toHaveText("Doručkuj");
  await guide.getByText("Promeni samo za danas").click();
  await expect(purposeInput).toHaveValue(purpose);
  await purposeInput.fill(todayPurpose);
  await stepNames.first().fill("Danas ovsena kaša");
  await button("Sačuvaj samo za danas").click();
  await expect(guide.getByRole("heading")).toHaveText("Danas ovsena kaša");
  const variants = guide.getByLabel("Izaberi rutinu samo za danas");
  await variants.selectOption({ label: quick + " · aktivna" });
  await expect(guide.getByRole("heading")).toHaveText(quick);
  await variants.selectOption({ label: regular });
  await expect(guide.getByRole("heading")).toHaveText("Danas ovsena kaša");
  await page.reload();
  await expect(guide.getByRole("heading")).toHaveText("Danas ovsena kaša");
  await guide.getByText("Svrha rutine").click();
  await expect(guide.getByText(todayPurpose)).toBeVisible();
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await fits();
    await page.screenshot({ path: test.info().outputPath("guide-" + width + ".png") });
  }
  await button("Pomeri na kraj").click();
  await expect(guide.getByRole("heading")).toHaveText("Prošetaj");
  await button("Preskoči").click();
  await expect(guide.getByRole("heading")).toHaveText("Danas ovsena kaša");
  await button("Gotovo").click();
  await expect(guide).toContainText("Urađeno 2 od 3 · Preskočeno 1");
  await page.goto("/routines");
  await expect(card(quick)).toContainText("Aktivna");
  await button("Opcije za " + regular).click();
  await option("Izmeni rutinu").click();
  await expect(purposeInput).toHaveValue(purpose);
  await expect(stepNames.nth(1)).toHaveValue("Doručkuj");
  await stepNames.nth(1).fill("Novi doručak");
  await button("Sačuvaj rutinu").click();
  await expect(card(regular)).toContainText("Novi doručak");
  await page.getByRole("link", { name: "Istorija" }).click();
  const history = page.locator("details").filter({ hasText: regular });
  await history.locator("summary").filter({ hasText: regular }).click();
  await expect(history.getByText(todayPurpose)).toBeVisible();
  await expect(history.getByText("Danas ovsena kaša", { exact: true })).toBeVisible();
  await expect(history.getByText("Novi doručak")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a scheduled routine can be shortened, focused and archived from a phone", async ({ page }) => {
  test.setTimeout(60000);
  const name = "Fokus " + Date.now();
  const button = (label: string) => page.getByRole("button", { name: label, exact: true });
  await signIn(page);
  await openEditor(page);
  await page.getByRole("textbox", { name: "Naziv rutine" }).fill(name);
  await page.getByLabel("Deo dana").fill(name);
  await page.getByLabel("Odredi vreme početka").check();
  await page.getByLabel("Podseti me 10 min ranije").check();
  await page.getByLabel("Naziv koraka").fill("Kafa");
  await page.getByLabel("Opcioni korak").check();
  await button("Dodaj korak").click();
  await page.getByLabel("Naziv koraka").nth(1).fill("Završi ponudu");
  await page.getByLabel("Vrsta koraka 2").selectOption("focus");
  await page.getByLabel("Minuta", { exact: true }).nth(1).fill("12");
  await button("Sačuvaj rutinu").click();
  const card = page.getByRole("article", { name });
  await expect(card).toContainText("08:00 · 12 min");
  await card.getByRole("link", { name: "Otvori vodič" }).click();
  const guide = page.getByRole("region", { name: "Vodič kroz rutine" });
  await expect(guide.getByRole("heading")).toHaveText(name);
  page.once("dialog", dialog => dialog.accept());
  await button("Samo obavezni · 12 min").click();
  await expect(guide.getByRole("heading")).toHaveText("Završi ponudu");
  await button("Pokreni Pomodoro").click();
  await expect(guide.getByRole("button", { name: /1[12]:\d\d · Pauziraj/ })).toBeVisible();
  await button("Gotovo").click();
  await expect(guide).toContainText("Urađeno 1 od 2 · Preskočeno 1");
  await guide.getByRole("link", { name: "Rutine" }).click();
  await button("Opcije za " + name).click();
  await page.getByRole("menuitem", { name: "Arhiviraj" }).click();
  await expect(card).toHaveCount(0);
  await page.getByText(/Arhiva \(/).click();
  await expect(page.getByText(name + " · " + name)).toBeVisible();
});

test("clearing durations keeps required steps and uses the configured Pomodoro only on request", async ({ page }) => {
  test.setTimeout(60000);
  const name = "Bez ometanja " + Date.now();
  const phone = "Ostavi telefon u kutiju sa tajmerom";
  const button = (label: string) => page.getByRole("button", { name: label, exact: true });
  const minutes = page.getByLabel("Minuta", { exact: true });
  const purpose = page.getByLabel("Svrha rutine", { exact: true });
  await page.addInitScript(() => localStorage.setItem("pomodoro:config:v2", JSON.stringify({ workMin: 25, breakMin: 5 })));
  await signIn(page);
  await openEditor(page);
  await page.getByRole("textbox", { name: "Naziv rutine" }).fill(name);
  await page.getByLabel("Deo dana").fill(name);
  await purpose.fill("Vreme za rad.");
  await page.getByLabel("Naziv koraka").fill(phone);
  await minutes.fill("5");
  await button("Dodaj korak").click();
  await page.getByLabel("Naziv koraka").nth(1).fill("Piši");
  await page.getByLabel("Vrsta koraka 2").selectOption("focus");
  await button("Sačuvaj rutinu").click();
  const card = page.getByRole("article", { name });
  await expect(card).toContainText("Svaki dan · 5 min");
  await button("Opcije za " + name).click();
  await page.getByRole("menuitem", { name: "Izmeni rutinu" }).click();
  await expect(minutes.first()).toHaveValue("5");
  await minutes.first().clear();
  await purpose.clear();
  await button("Sačuvaj rutinu").click();
  await expect(card).toBeVisible();
  await page.reload();
  await expect(card).toBeVisible();
  await expect(card).not.toContainText(/\bmin\b|Svrha rutine/);
  await card.getByRole("link", { name: "Otvori vodič" }).click();
  const guide = page.getByRole("region", { name: "Vodič kroz rutine" });
  await button("Pokreni rutinu").click();
  await expect(guide.getByRole("heading")).toHaveText(phone);
  await guide.getByText("Svi koraci").click();
  await expect(guide.getByRole("listitem")).toHaveText(["1." + phone, "2.Piši"]);
  await expect(guide).not.toContainText("Svrha rutine");
  await button("Gotovo").click();
  await button("Pokreni Pomodoro · 25 min").click();
  await expect(guide.getByRole("button", { name: /2[45]:\d\d · Pauziraj/ })).toBeVisible();
  await button("Gotovo").click();
  await expect(guide).toContainText("Urađeno 2 od 2");
});
