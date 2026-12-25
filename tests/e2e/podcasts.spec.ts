import { expect, test } from "@playwright/test";

test.use({
  baseURL: process.env.LIFE_OS_E2E_URL ?? "http://127.0.0.1:3210",
  browserName: "chromium",
  channel: process.env.LIFE_OS_E2E_CHANNEL || undefined,
  viewport: { width: 390, height: 844 },
});

test("podcast lists persist, retain failed edits, and open original platform links", async ({ page, context }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/access");
  await page.getByLabel("Lozinka").fill(process.env.LIFE_OS_E2E_PASSWORD ?? "life-os-disposable-smoke-password-2026");
  await page.getByRole("button", { name: "Prijavi se" }).click();
  await expect(page).toHaveURL("/");
  await page.waitForLoadState("load");
  await page.getByRole("button", { name: "Otvori navigaciju" }).click();
  await page.getByRole("link", { name: "Podkasti", exact: true }).click();
  await expect(page).toHaveURL("/podcasts");
  await expect(page.getByRole("heading", { name: "Podkasti", exact: true })).toBeVisible();

  const name = `Za šetnju ${Date.now()}`;
  const newList = page.getByRole("button", { name: "Nova lista", exact: true });
  if (await newList.isVisible()) await newList.click();
  await page.getByLabel("Nova lista podkasta").fill(name);
  await page.getByRole("button", { name: "Napravi listu", exact: true }).click();
  let list = page.getByRole("region", { name, exact: true });
  await expect(list).toBeVisible();
  await list.getByRole("button", { name: "Dodaj link", exact: true }).click();
  await list.getByLabel("Naziv podkasta, epizode ili pesme").fill("Razgovor o nauci");
  const originalURL = "https://open.spotify.com/episode/123?si=test&t=60";
  await list.getByLabel("Link do platforme").fill(originalURL);
  await list.getByRole("button", { name: "Sačuvaj link", exact: true }).click();
  await expect(list.getByRole("link", { name: /Razgovor o nauci/ })).toHaveAttribute("href", originalURL);
  await page.reload();
  await expect(list.getByRole("link", { name: /Razgovor o nauci/ })).toBeVisible();

  await list.getByRole("link", { name: "Sve liste" }).click();
  await expect(page).toHaveURL("/podcasts");
  await expect(page.getByRole("link", { name: /Razgovor o nauci/ })).toHaveCount(0);
  await page.getByRole("searchbox").fill(name.replace("š", "s"));
  const results = page.getByRole("list", { name: "Liste podkasta" }).getByRole("link");
  await expect(results).toHaveCount(1);
  await results.first().click();
  await expect(list.getByRole("link", { name: /Razgovor o nauci/ })).toBeVisible();

  await context.route("https://open.spotify.com/**", (route) => route.fulfill({ body: "Platform test" }));
  const opened = page.waitForEvent("popup");
  await list.getByRole("link", { name: /Razgovor o nauci/ }).click();
  const popup = await opened;
  await popup.waitForLoadState("domcontentloaded");
  expect(popup.url()).toBe(originalURL);
  expect(await popup.evaluate(() => window.opener === null)).toBe(true);
  await popup.close();

  await list.getByRole("button", { name: "Opcije linka: Razgovor o nauci", exact: true }).click();
  await page.getByRole("menuitem", { name: "Izmeni link" }).click();
  await list.getByLabel("Naziv podkasta, epizode ili pesme").fill("Izmenjena epizoda");
  await list.getByLabel("Link do platforme").fill("https://www.youtube.com/watch?v=test");
  let failWrites = true;
  await page.route("**/podcasts?*", (route) => failWrites && route.request().method() === "POST" ? route.abort("failed") : route.continue());
  await list.getByRole("button", { name: "Sačuvaj izmene", exact: true }).click();
  await expect(list.getByRole("alert")).toContainText("Uneti podaci su ostali u formi");
  await expect(list.getByLabel("Naziv podkasta, epizode ili pesme")).toHaveValue("Izmenjena epizoda");
  failWrites = false;
  await list.getByRole("button", { name: "Sačuvaj izmene", exact: true }).click();
  await expect(list.getByRole("link", { name: /Izmenjena epizoda/ })).toHaveAttribute("href", "https://www.youtube.com/watch?v=test");

  await list.getByRole("button", { name: "Opcije liste" }).click();
  await page.getByRole("menuitem", { name: "Preimenuj" }).click();
  await list.getByLabel("Novi naziv liste").fill(`${name} gotovo`);
  await list.getByRole("button", { name: "Sačuvaj", exact: true }).click();
  list = page.getByRole("region", { name: `${name} gotovo`, exact: true });
  await expect(list).toBeVisible();
  await page.reload();
  await expect(list.getByRole("link", { name: /Izmenjena epizoda/ })).toBeVisible();
  for (const width of [360, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  }
  await page.screenshot({ path: test.info().outputPath("podcasts-desktop.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: test.info().outputPath("podcasts-mobile.png"), fullPage: true });

  page.once("dialog", (dialog) => dialog.accept());
  await list.getByRole("button", { name: "Opcije linka: Izmenjena epizoda" }).click();
  await page.getByRole("menuitem", { name: "Obriši link" }).click();
  await expect(list.getByText("Ova lista je prazna.", { exact: false })).toBeVisible();
  await list.getByRole("button", { name: "Dodaj link", exact: true }).click();
  await list.getByLabel("Naziv podkasta, epizode ili pesme").fill("Još jedna epizoda");
  await list.getByLabel("Link do platforme").fill("https://podcasts.apple.com/us/podcast/example/id123");
  await list.getByRole("button", { name: "Sačuvaj link", exact: true }).click();
  await expect(list.getByRole("link", { name: /Još jedna epizoda/ })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await list.getByRole("button", { name: "Opcije liste" }).click();
  await page.getByRole("menuitem", { name: "Obriši listu" }).click();
  await expect(page).toHaveURL("/podcasts");
  await expect(page.getByRole("link", { name: new RegExp(name) })).toHaveCount(0);
  await expect(list).toHaveCount(0);
  await page.reload();
  await expect(list).toHaveCount(0);
  expect(errors).toEqual([]);
});
