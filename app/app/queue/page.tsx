import { Suspense } from "react";
import { listSearchJobs } from "@/lib/services/search-service";
import { listFolders } from "@/lib/services/folder-service";
import { SearchForm } from "@/components/forms/search-form";
import { QueueTable } from "@/components/tables/queue-table";

export const metadata = { title: "Search Queue · Brand Discovery" };
export const dynamic = "force-dynamic";

export default async function QueuePage() {
  const [jobs, folders] = await Promise.all([listSearchJobs({ limit: 100 }), listFolders()]);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Search Queue</h1>
        <p className="text-sm text-muted-foreground">
          Submit AdSpy keyword searches. Enriched results land on the Brands page.
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Page cap is per-search and optional. Leave it blank to paginate until AdSpy exhausts
          naturally; long uncapped runs resume across cron ticks automatically.
        </p>
      </header>

      <SearchForm folders={folders.map((f) => ({ id: f.id, name: f.name }))} />

      <section>
        <h2 className="mb-2 text-lg font-semibold">Recent jobs</h2>
        <Suspense>
          <QueueTable rows={jobs} />
        </Suspense>
      </section>
    </div>
  );
}
