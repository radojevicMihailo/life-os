import { cookies } from "next/headers";
import { ACCESS_COOKIE_NAME, configuredAccessPassword, verifyAccessSession } from "@/lib/access";

export async function hasHabitAccess() {
  const password = configuredAccessPassword();
  return !!password && verifyAccessSession((await cookies()).get(ACCESS_COOKIE_NAME)?.value, password);
}
