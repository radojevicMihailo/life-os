"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { belgradeDayBounds, belgradeDayKey } from "@/lib/day";

export function RefreshOnNewDay({ day }: { day: string }) {
  const router = useRouter();
  useEffect(() => {
    const check = () => { if (belgradeDayKey(new Date()) !== day) router.refresh(); };
    const timeout = window.setTimeout(check, Math.max(100, belgradeDayBounds(day).end.getTime() - Date.now() + 100));
    window.addEventListener("focus", check);
    return () => { clearTimeout(timeout); window.removeEventListener("focus", check); };
  }, [day, router]);
  return null;
}
