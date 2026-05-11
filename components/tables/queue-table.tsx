"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatDistanceToNow, formatDuration, intervalToDuration } from "date-fns";
import { RefreshCw, Ban } from "lucide-react";
import { toast } from "sonner";

import { getLanguageLabel } from "@/lib/constants/languages";
import { formatCompletionStatus, formatPageCapLabel } from "@/lib/jobs/completion-status";
import { formatNumber } from "@/lib/utils";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { abortSearchJobAction } from "@/server/actions";
import type { SearchJob } from "@/db/schema";

/** Statuses where the user can still cancel. Open-ended so adding `paused`
 *  later is a one-line change. */
const ABORTABLE = new Set(["queued", "running"]);

export function QueueTable({ rows }: { rows: SearchJob[] }) {
  const router = useRouter();
  const [now, setNow] = useState(() => Date.now());
  const [pending, startTransition] = useTransition();

  // Re-render elapsed time once per second for running jobs.
  useEffect(() => {
    const hasActive = rows.some((r) => r.status === "running" || r.status === "queued");
    if (!hasActive) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [rows]);

  // Lightweight auto-refresh while jobs are in flight.
  useEffect(() => {
    const active = rows.some((r) => r.status === "running" || r.status === "queued");
    if (!active) return;
    const t = setInterval(() => router.refresh(), 5_000);
    return () => clearInterval(t);
  }, [rows, router]);

  if (rows.length === 0) {
    return (
      <div className="rounded-md border p-8 text-center text-sm text-muted-foreground">
        No searches yet. Submit one above to get started.
      </div>
    );
  }

  return (
    <div className="rounded-md border">
      <div className="flex items-center justify-between border-b px-3 py-2">
        <p className="text-xs text-muted-foreground">{rows.length} job(s)</p>
        <Button variant="ghost" size="sm" onClick={() => router.refresh()}>
          <RefreshCw className="mr-2 h-3.5 w-3.5" /> Refresh
        </Button>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Keyword</TableHead>
            <TableHead>Lang</TableHead>
            <TableHead>Source</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Page cap</TableHead>
            <TableHead>Pages</TableHead>
            <TableHead className="text-right">Ads</TableHead>
            <TableHead className="text-right">Candidates</TableHead>
            <TableHead className="text-right">Brands</TableHead>
            <TableHead>Elapsed</TableHead>
            <TableHead>Notes</TableHead>
            <TableHead>Submitted</TableHead>
            <TableHead>Completed</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const elapsed = row.startedAt
              ? (row.completedAt ?? new Date(now)).getTime() - new Date(row.startedAt).getTime()
              : null;
            const abortInFlight = !!row.abortRequestedAt && row.status === "running";
            const completion = formatCompletionStatus(row);
            return (
              <TableRow key={row.id}>
                <TableCell className="font-medium">{row.keyword}</TableCell>
                <TableCell>
                  {row.language ? (
                    <span className="flex items-center gap-1.5">
                      <span>{getLanguageLabel(row.language)}</span>
                      <code className="rounded bg-muted px-1 py-0.5 font-mono text-[10px] text-muted-foreground">
                        {row.language}
                      </code>
                    </span>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell className="text-xs uppercase text-muted-foreground">
                  {row.source}
                </TableCell>
                <TableCell>
                  <span className="flex flex-col gap-0.5">
                    <span className="flex items-center gap-1.5">
                      <Badge variant={completion.badge}>{completion.label}</Badge>
                      {abortInFlight && (
                        <span className="text-[10px] uppercase text-muted-foreground">
                          aborting…
                        </span>
                      )}
                    </span>
                  </span>
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {formatPageCapLabel(row.pageCap)}
                </TableCell>
                <TableCell className="text-xs tabular-nums text-muted-foreground">
                  {row.pageCap != null
                    ? `${row.progressCurrent}/${row.pageCap}`
                    : row.progressCurrent > 0
                      ? `${row.progressCurrent}`
                      : "—"}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatNumber(row.totalAdsSeen)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatNumber(row.totalCandidateIdsExtracted)}
                </TableCell>
                <TableCell className="text-right tabular-nums">{row.brandsFoundCount}</TableCell>
                <TableCell>{formatElapsed(elapsed)}</TableCell>
                <TableCell className="max-w-[24ch] truncate text-xs text-muted-foreground">
                  {row.errorCode ? `${row.errorCode} · ${row.errorMessage}` : (row.notes ?? "")}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {formatDistanceToNow(row.submittedAt, { addSuffix: true })}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {row.completedAt
                    ? formatDistanceToNow(row.completedAt, { addSuffix: true })
                    : "—"}
                </TableCell>
                <TableCell className="text-right">
                  {ABORTABLE.has(row.status) && !abortInFlight ? (
                    <AbortButton
                      jobId={row.id}
                      keyword={row.keyword}
                      isRunning={row.status === "running"}
                      pending={pending}
                      onConfirm={(jobId) =>
                        startTransition(async () => {
                          const res = await abortSearchJobAction({ id: jobId });
                          if (!res.ok) {
                            toast.error(res.error);
                            return;
                          }
                          if (res.alreadyTerminal) toast.info("Job already finished.");
                          else toast.success("Abort requested.");
                          router.refresh();
                        })
                      }
                    />
                  ) : null}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

function AbortButton({
  jobId,
  keyword,
  isRunning,
  pending,
  onConfirm,
}: {
  jobId: string;
  keyword: string;
  isRunning: boolean;
  pending: boolean;
  onConfirm: (jobId: string) => void;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" disabled={pending}>
          <Ban className="mr-1 h-3.5 w-3.5" /> Abort
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Abort “{keyword}”?</AlertDialogTitle>
          <AlertDialogDescription>
            {isRunning
              ? "The worker will stop after the current candidate finishes. Brands already discovered will remain in the database; the job is marked aborted in history."
              : "The job hasn't started yet — it will be marked aborted and won't run."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep running</AlertDialogCancel>
          <AlertDialogAction onClick={() => onConfirm(jobId)}>Abort job</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function formatElapsed(ms: number | null): string {
  if (ms == null) return "—";
  if (ms < 1000) return `${ms}ms`;
  return formatDuration(intervalToDuration({ start: 0, end: ms }), {
    format: ["hours", "minutes", "seconds"],
  });
}
