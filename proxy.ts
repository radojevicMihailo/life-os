import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE_NAME, ACCESS_SESSION_SECONDS, configuredAccessPassword, issueAccessSession, verifyAccessSession } from "@/lib/access";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/_next/") || ["/favicon.ico", "/icon.svg", "/icon-192.png", "/icon-512.png", "/icon-maskable-512.png", "/apple-icon.png", "/manifest.webmanifest", "/sw.js"].includes(pathname)) {
    return NextResponse.next();
  }
  // This route validates its own Bearer CRON_SECRET; it does not use browser sessions.
  if (pathname === "/api/finance/daily-refresh" && request.method === "GET") return NextResponse.next();
  // The transaction API verifies its own Shortcut Bearer token, independently of Safari.
  if (pathname === "/api/finance/transactions" && request.method === "POST") return NextResponse.next();
  if (pathname === "/api/health" && request.method === "GET") return NextResponse.next();
  if (pathname === "/access" && (request.method === "GET" || request.method === "HEAD")) return NextResponse.next();
  if (pathname === "/api/access/login" && request.method === "POST") return NextResponse.next();

  const password = configuredAccessPassword();
  if (password && verifyAccessSession(request.cookies.get(ACCESS_COOKIE_NAME)?.value, password)) {
    const response = NextResponse.next();
    if (request.method === "GET" || request.method === "HEAD") {
      response.cookies.set(ACCESS_COOKIE_NAME, issueAccessSession(password), {
        httpOnly: true,
        secure: new URL(process.env.APP_ORIGIN ?? request.url).protocol === "https:",
        sameSite: "lax",
        path: "/",
        maxAge: ACCESS_SESSION_SECONDS,
      });
    }
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }

  if (request.method === "GET" || request.method === "HEAD") {
    if (!pathname.startsWith("/api/")) {
      const response = NextResponse.redirect(new URL("/access", request.url));
      response.headers.set("Cache-Control", "no-store");
      return response;
    }
  }
  return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
}

export const config = { matcher: "/:path*" };
