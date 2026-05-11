import "@/lib/server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./index";
import { PermissionError } from "@/lib/errors";

export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}

export async function getUserOrRedirect() {
  const session = await getSession();
  if (!session?.user) redirect("/login");
  return session;
}

export async function requireAdmin() {
  const session = await getSession();
  if (!session?.user) throw new PermissionError("Authentication required");
  if (session.user.role !== "admin") throw new PermissionError("Admin role required");
  return session;
}
