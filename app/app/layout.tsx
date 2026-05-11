import { getUserOrRedirect } from "@/lib/auth/session";
import { AppShell } from "@/components/app-shell/app-shell";

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const session = await getUserOrRedirect();
  return <AppShell user={session.user}>{children}</AppShell>;
}
