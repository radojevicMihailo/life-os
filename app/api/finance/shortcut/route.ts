import { readFile } from "node:fs/promises";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Session-protected by proxy.ts. This file contains a private write credential.
export async function GET() {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    const file = await readFile(process.env.FINANCE_SHORTCUT_FILE ?? "/data/shortcuts/expense.shortcut");
    return new Response(file, {
      headers: {
        ...headers,
        "Content-Type": "application/x-apple-shortcut",
        "Content-Disposition": 'attachment; filename="Dodaj-trosak.shortcut"',
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return Response.json({ error: "shortcut_not_configured" }, { status: 503, headers });
    }
    throw error;
  }
}
