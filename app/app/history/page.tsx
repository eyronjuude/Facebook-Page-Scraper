import { listSearchJobs, getSearchJobEvents } from "@/lib/services/search-service";
import { HistoryTable } from "@/components/tables/history-table";

export const metadata = { title: "Search History · Brand Discovery" };
export const dynamic = "force-dynamic";

export default async function HistoryPage() {
  const jobs = await listSearchJobs({ limit: 200 });

  // Pre-fetch a small page of events for the first 10 jobs so the expandable
  // drawer renders instantly. Lazy loading the rest is a future enhancement.
  const eventsByJob = Object.fromEntries(
    await Promise.all(
      jobs.slice(0, 10).map(async (j) => [j.id, await getSearchJobEvents(j.id)] as const),
    ),
  );

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Search History</h1>
        <p className="text-sm text-muted-foreground">
          Read-only audit of every search submission, its progress events, and outcome.
        </p>
      </header>
      <HistoryTable rows={jobs} eventsByJob={eventsByJob} />
    </div>
  );
}
