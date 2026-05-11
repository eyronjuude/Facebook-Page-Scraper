"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Search, Boxes, Ban, History as HistoryIcon } from "lucide-react";
import { toast } from "sonner";
import { signOut } from "@/lib/auth/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

type NavUser = { id: string; email: string; name: string; role?: string | null };

const NAV = [
  { href: "/app/queue", label: "Search Queue", icon: Search },
  { href: "/app/brands", label: "Brands", icon: Boxes },
  { href: "/app/blacklist", label: "Blacklist", icon: Ban },
  { href: "/app/history", label: "History", icon: HistoryIcon },
];

export function AppShell({ user, children }: { user: NavUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  async function onSignOut() {
    await signOut();
    toast.success("Signed out");
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-60 shrink-0 flex-col border-r bg-muted/30 md:flex">
        <div className="flex h-14 items-center px-4 font-semibold tracking-tight">
          Brand Discovery
        </div>
        <Separator />
        <nav className="flex-1 space-y-1 p-2">
          {NAV.map((item) => {
            const active = pathname === item.href || pathname.startsWith(item.href + "/");
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors",
                  active
                    ? "bg-background font-medium shadow-sm"
                    : "text-muted-foreground hover:bg-background/60 hover:text-foreground",
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <Separator />
        <div className="p-3 text-xs text-muted-foreground">
          <div className="truncate font-medium text-foreground">{user.name}</div>
          <div className="truncate">{user.email}</div>
          {user.role && <div className="mt-1 uppercase tracking-wide">{user.role}</div>}
        </div>
      </aside>

      <div className="flex flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b px-4">
          <div className="text-sm text-muted-foreground md:hidden">{user.email}</div>
          <div className="ml-auto flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={onSignOut}>
              <LogOut className="mr-2 h-4 w-4" />
              Sign out
            </Button>
          </div>
        </header>
        <main className="flex-1 overflow-x-hidden p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
