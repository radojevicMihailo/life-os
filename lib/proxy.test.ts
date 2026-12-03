import { afterEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { ACCESS_COOKIE_NAME, issueAccessSession, verifyAccessSession } from "@/lib/access";
import { proxy } from "../proxy";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

it("renews a valid session so it survives its original expiry", () => {
  const password = "life-os-disposable-smoke-password-2026";
  const issuedAt = new Date("2026-09-01T10:00:00Z");
  const visitedAt = new Date("2026-09-25T10:00:00Z");
  vi.stubEnv("LIFE_OS_ACCESS_PASSWORD", password);
  vi.stubEnv("APP_ORIGIN", "https://life-os.example");
  vi.useFakeTimers();
  vi.setSystemTime(visitedAt);

  const oldToken = issueAccessSession(password, issuedAt);
  const request = new NextRequest("http://0.0.0.0:3000/plans", {
    headers: { cookie: `${ACCESS_COOKIE_NAME}=${oldToken}` },
  });
  const response = proxy(request);
  const renewedToken = response.cookies.get(ACCESS_COOKIE_NAME)?.value;

  expect(response.status).toBe(200);
  expect(renewedToken).toBeDefined();
  expect(response.headers.get("set-cookie")).toMatch(/Secure;.*HttpOnly|HttpOnly;.*Secure/);
  expect(verifyAccessSession(oldToken, password, new Date("2026-10-02T10:00:00Z"))).toBe(false);
  expect(verifyAccessSession(renewedToken, password, new Date("2026-10-02T10:00:00Z"))).toBe(true);
});


it("serves the push worker and app icons without an access session", () => {
  for (const path of ["/sw.js", "/icon-192.png", "/icon-512.png", "/icon-maskable-512.png", "/apple-icon.png"]) {
    const response = proxy(new NextRequest(`https://life-os.example${path}`));
    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
  }
});


it("lets only the refresh GET reach its own bearer authentication without a session", () => {
  const refresh = proxy(new NextRequest("https://life-os.example/api/finance/daily-refresh"));
  expect(refresh.headers.get("x-middleware-next")).toBe("1");
  for (const [path, method] of [["/api/finance/daily-refresh", "POST"], ["/api/finance/transactions", "GET"]]) {
    expect(proxy(new NextRequest(`https://life-os.example${path}`, { method })).status).toBe(401);
  }
});

it("lets only transaction POST reach its bearer authentication without a browser session", () => {
  vi.stubEnv("LIFE_OS_ACCESS_PASSWORD", "life-os-disposable-smoke-password-2026");
  const response = proxy(new NextRequest("https://life-os.example/api/finance/transactions", { method: "POST" }));
  expect(response.headers.get("x-middleware-next")).toBe("1");
  expect(response.headers.get("set-cookie")).toBeNull();
  for (const [path, method] of [
    ["/api/finance/transactions", "GET"],
    ["/api/finance/transactions", "DELETE"],
    ["/api/finance/transactions/other", "POST"],
    ["/api/finance/shortcut", "GET"],
    ["/api/finance/shortcut", "POST"],
  ]) {
    expect(proxy(new NextRequest(`https://life-os.example${path}`, { method })).status).toBe(401);
  }
});
