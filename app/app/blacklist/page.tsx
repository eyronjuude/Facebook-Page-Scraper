import { listBlacklist } from "@/lib/services/blacklist-service";
import { BlacklistTable } from "@/components/tables/blacklist-table";

export const metadata = { title: "Blacklist · Brand Discovery" };
export const dynamic = "force-dynamic";

export default async function BlacklistPage() {
  const rows = await listBlacklist();
  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Blacklist</h1>
        <p className="text-sm text-muted-foreground">
          Future searches skip these Meta page IDs and log a `blacklist.skipped` event.
        </p>
      </header>
      <BlacklistTable rows={rows} />
    </div>
  );
}
