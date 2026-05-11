"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { format } from "date-fns";
import { ExternalLink, RefreshCw, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import {
  refetchBlacklistedAction,
  removeFromBlacklistAction,
  restoreFromBlacklistAction,
} from "@/server/actions";
import type { BlacklistedBrand } from "@/db/schema";

export function BlacklistTable({ rows }: { rows: BlacklistedBrand[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  if (rows.length === 0) {
    return (
      <div className="rounded-md border p-8 text-center text-sm text-muted-foreground">
        Blacklist is empty. Delete brands with the “also blacklist” option to add entries here.
      </div>
    );
  }

  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Page Name</TableHead>
            <TableHead>Meta Page ID</TableHead>
            <TableHead>Facebook</TableHead>
            <TableHead>Ad Library</TableHead>
            <TableHead>Reason</TableHead>
            <TableHead>Blacklisted</TableHead>
            <TableHead>Last Enriched</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="font-medium">{r.pageName ?? "—"}</TableCell>
              <TableCell className="font-mono text-xs">{r.metaPageId}</TableCell>
              <TableCell>
                {r.facebookPageUrl ? (
                  <a
                    href={r.facebookPageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-sm hover:underline"
                  >
                    Open <ExternalLink className="h-3 w-3" />
                  </a>
                ) : (
                  "—"
                )}
              </TableCell>
              <TableCell>
                {r.adLibraryUrl ? (
                  <a
                    href={r.adLibraryUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm hover:underline"
                  >
                    Library
                  </a>
                ) : (
                  "—"
                )}
              </TableCell>
              <TableCell className="max-w-[24ch] truncate text-xs text-muted-foreground">
                {r.reason ?? "—"}
              </TableCell>
              <TableCell className="text-xs">
                {format(r.blacklistedAt, "yyyy-MM-dd HH:mm")}
              </TableCell>
              <TableCell className="text-xs">
                {r.lastEnrichedAt ? format(r.lastEnrichedAt, "yyyy-MM-dd") : "—"}
              </TableCell>
              <TableCell className="text-right">
                <div className="flex justify-end gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    title="Enrich (refetch)"
                    disabled={pending}
                    onClick={() =>
                      startTransition(async () => {
                        const res = await refetchBlacklistedAction({ metaPageId: r.metaPageId });
                        if (!res.ok) toast.error(res.error);
                        else toast.success("Enrichment requested.");
                      })
                    }
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    title="Restore as brand"
                    disabled={pending}
                    onClick={() =>
                      startTransition(async () => {
                        const res = await restoreFromBlacklistAction({ id: r.id });
                        if (!res.ok) toast.error(res.error);
                        else {
                          toast.success("Restored to brands.");
                          router.refresh();
                        }
                      })
                    }
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    title="Remove from blacklist"
                    disabled={pending}
                    onClick={() =>
                      startTransition(async () => {
                        const res = await removeFromBlacklistAction({ id: r.id });
                        if (!res.ok) toast.error(res.error);
                        else {
                          toast.success("Removed.");
                          router.refresh();
                        }
                      })
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
