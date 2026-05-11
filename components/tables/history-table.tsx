"use client";
import { Fragment, useState } from "react";
import { format, formatDuration, intervalToDuration } from "date-fns";
import { ChevronRight } from "lucide-react";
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
import type { SearchJob, SearchJobEvent } from "@/db/schema";
import { formatCompletionStatus, formatPageCapLabel } from "@/lib/jobs/completion-status";
import { formatNumber } from "@/lib/utils";

export function HistoryTable({
  rows,
  eventsByJob,
}: {
  rows: SearchJob[];
  eventsByJob: Record<string, SearchJobEvent[] | undefined>;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-8" />
            <TableHead>Keyword</TableHead>
            <TableHead>Lang</TableHead>
            <TableHead>Source</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Page cap</TableHead>
            <TableHead>Pages</TableHead>
            <TableHead className="text-right">Ads</TableHead>
            <TableHead className="text-right">Candidates</TableHead>
            <TableHead className="text-right">Brands</TableHead>
            <TableHead>Duration</TableHead>
            <TableHead>Submitted</TableHead>
            <TableHead>Completed</TableHead>
            <TableHead>Notes</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const isOpen = expanded === row.id;
            const completion = formatCompletionStatus(row);
            return (
              <Fragment key={row.id}>
                <TableRow className={isOpen ? "bg-muted/40" : undefined}>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => setExpanded(isOpen ? null : row.id)}
                    >
                      <ChevronRight
                        className={`h-3.5 w-3.5 transition-transform ${isOpen ? "rotate-90" : ""}`}
                      />
                    </Button>
                  </TableCell>
                  <TableCell className="font-medium">{row.keyword}</TableCell>
                  <TableCell>{row.language ?? "—"}</TableCell>
                  <TableCell className="text-xs uppercase text-muted-foreground">
                    {row.source}
                  </TableCell>
                  <TableCell>
                    <Badge variant={completion.badge}>{completion.label}</Badge>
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
                  <TableCell className="text-xs">
                    {row.durationMs
                      ? formatDuration(intervalToDuration({ start: 0, end: row.durationMs }), {
                          format: ["minutes", "seconds"],
                        })
                      : "—"}
                  </TableCell>
                  <TableCell className="text-xs">
                    {format(row.submittedAt, "yyyy-MM-dd HH:mm")}
                  </TableCell>
                  <TableCell className="text-xs">
                    {row.completedAt ? format(row.completedAt, "yyyy-MM-dd HH:mm") : "—"}
                  </TableCell>
                  <TableCell className="max-w-[24ch] truncate text-xs text-muted-foreground">
                    {row.errorCode ? `${row.errorCode}: ${row.errorMessage}` : (row.notes ?? "")}
                  </TableCell>
                </TableRow>
                {isOpen && (
                  <TableRow>
                    <TableCell colSpan={14} className="bg-muted/20">
                      <div className="grid gap-4 p-2 md:grid-cols-2">
                        <section>
                          <h4 className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
                            Payload
                          </h4>
                          <pre className="max-h-64 overflow-auto rounded bg-background p-2 text-[11px]">
                            {JSON.stringify(row.adspyPayload, null, 2)}
                          </pre>
                        </section>
                        <section>
                          <h4 className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
                            Events
                          </h4>
                          <ul className="max-h-64 space-y-1 overflow-auto text-xs">
                            {(eventsByJob[row.id] ?? []).map((e) => (
                              <li key={e.id} className="flex gap-2">
                                <span className="tabular-nums text-muted-foreground">
                                  {format(e.createdAt, "HH:mm:ss")}
                                </span>
                                <Badge variant={e.level === "error" ? "destructive" : "muted"}>
                                  {e.code}
                                </Badge>
                                <span className="truncate">{e.message ?? ""}</span>
                              </li>
                            ))}
                            {(eventsByJob[row.id] ?? []).length === 0 && (
                              <li className="text-muted-foreground">No events yet.</li>
                            )}
                          </ul>
                        </section>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
