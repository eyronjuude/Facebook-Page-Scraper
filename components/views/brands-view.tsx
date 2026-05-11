"use client";
import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryStates, parseAsString } from "nuqs";
import { format } from "date-fns";
import {
  ChevronDown,
  ExternalLink,
  Pencil,
  RefreshCw,
  Trash2,
  Folder as FolderIcon,
  Plus,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  createFolderAction,
  deleteBrandAction,
  deleteFolderAction,
  moveBrandAction,
  refetchBrandAction,
  updateSimilarwebAction,
} from "@/server/actions";
import { formatNumber } from "@/lib/utils";
import type { BrandWithFolder } from "@/lib/services/brand-service";

interface Props {
  brands: BrandWithFolder[];
  total: number;
  folders: { id: string; name: string; brandCount: number }[];
  activeFolderId: string | null;
}

export function BrandsView({ brands, total, folders, activeFolderId }: Props) {
  const router = useRouter();
  const [filters, setFilters] = useQueryStates({
    search: parseAsString.withDefault(""),
    folder: parseAsString.withDefault(""),
    minAge: parseAsString.withDefault(""),
    minAds: parseAsString.withDefault(""),
  });
  const [pending, startTransition] = useTransition();

  const filtered = useMemo(() => brands, [brands]);

  return (
    <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
      {/* Sidebar: folders */}
      <aside className="space-y-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Folders</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <FolderRow
              active={!activeFolderId}
              label="All brands"
              count={folders.reduce((s, f) => s + f.brandCount, 0)}
              href="/app/brands"
            />
            <FolderRow
              active={activeFolderId === "unfiled"}
              label="Unfiled"
              count={null}
              href="/app/brands?folder=unfiled"
            />
            {folders.map((f) => (
              <FolderRow
                key={f.id}
                active={activeFolderId === f.id}
                label={f.name}
                count={f.brandCount}
                href={`/app/brands?folder=${f.id}`}
                onDelete={() =>
                  startTransition(async () => {
                    const r = await deleteFolderAction({ id: f.id, cascade: false });
                    if (!r.ok) toast.error(r.error);
                    else {
                      toast.success("Folder deleted. Brands moved to Unfiled.");
                      router.refresh();
                    }
                  })
                }
              />
            ))}
            <CreateFolderInline
              onCreate={(name) =>
                startTransition(async () => {
                  const r = await createFolderAction({ name });
                  if (!r.ok) toast.error(r.error);
                  else {
                    toast.success("Folder created.");
                    router.refresh();
                  }
                })
              }
            />
          </CardContent>
        </Card>
      </aside>

      <section className="space-y-4">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Brands</h1>
            <p className="text-sm text-muted-foreground">
              {formatNumber(filtered.length)} shown · {formatNumber(total)} match filters
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Input
              placeholder="Search page name / URL / ID"
              className="w-64"
              defaultValue={filters.search}
              onChange={(e) => setFilters({ search: e.target.value })}
            />
            <Input
              type="number"
              placeholder="Min age (days)"
              className="w-32"
              defaultValue={filters.minAge}
              onChange={(e) => setFilters({ minAge: e.target.value })}
            />
            <Input
              type="number"
              placeholder="Min active ads"
              className="w-36"
              defaultValue={filters.minAds}
              onChange={(e) => setFilters({ minAds: e.target.value })}
            />
            <Button variant="outline" size="sm" onClick={() => router.refresh()}>
              <RefreshCw className="mr-2 h-3.5 w-3.5" /> Refresh
            </Button>
          </div>
        </header>

        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Page</TableHead>
                <TableHead>Ad Library</TableHead>
                <TableHead className="text-right">Active Ads</TableHead>
                <TableHead>Created</TableHead>
                <TableHead className="text-right">Age (d)</TableHead>
                <TableHead>SimilarWeb</TableHead>
                <TableHead>Folder</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    className="py-10 text-center text-sm text-muted-foreground"
                  >
                    No brands match the current filters.
                  </TableCell>
                </TableRow>
              )}
              {filtered.map((b) => (
                <BrandRow
                  key={b.id}
                  brand={b}
                  folders={folders}
                  pending={pending}
                  onChange={() => router.refresh()}
                  startTransition={startTransition}
                />
              ))}
            </TableBody>
          </Table>
        </div>
      </section>
    </div>
  );
}

function FolderRow({
  label,
  count,
  href,
  active,
  onDelete,
}: {
  label: string;
  count: number | null;
  href: string;
  active: boolean;
  onDelete?: () => void;
}) {
  return (
    <div className="group flex items-center gap-1">
      <Link
        href={href}
        className={`flex flex-1 items-center justify-between rounded px-2 py-1 text-sm ${
          active ? "bg-muted font-medium" : "hover:bg-muted/60"
        }`}
      >
        <span className="flex items-center gap-2 truncate">
          <FolderIcon className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="truncate">{label}</span>
        </span>
        {count != null && (
          <Badge variant="muted" className="text-[10px]">
            {count}
          </Badge>
        )}
      </Link>
      {onDelete && (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 opacity-0 group-hover:opacity-100"
            >
              <Trash2 className="h-3 w-3" />
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete folder?</AlertDialogTitle>
              <AlertDialogDescription>
                Brands in this folder will be moved to Unfiled. The brands themselves are kept.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={onDelete}>Delete folder</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}

function CreateFolderInline({ onCreate }: { onCreate: (name: string) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  if (!open) {
    return (
      <Button
        variant="ghost"
        size="sm"
        className="w-full justify-start"
        onClick={() => setOpen(true)}
      >
        <Plus className="mr-2 h-3.5 w-3.5" /> New folder
      </Button>
    );
  }
  return (
    <form
      className="flex gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        onCreate(name.trim());
        setName("");
        setOpen(false);
      }}
    >
      <Input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Folder name"
        autoFocus
      />
      <Button type="submit" size="sm">
        Add
      </Button>
    </form>
  );
}

function BrandRow({
  brand,
  folders,
  pending,
  onChange,
  startTransition,
}: {
  brand: BrandWithFolder;
  folders: { id: string; name: string }[];
  pending: boolean;
  onChange: () => void;
  startTransition: React.TransitionStartFunction;
}) {
  return (
    <TableRow>
      <TableCell className="max-w-[28ch]">
        <a
          href={brand.facebookPageUrl ?? "#"}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-1 font-medium hover:underline"
        >
          <span className="truncate">{brand.pageName ?? brand.metaPageId}</span>
          <ExternalLink className="h-3 w-3 text-muted-foreground" />
        </a>
        <span className="text-xs text-muted-foreground">{brand.metaPageId}</span>
      </TableCell>
      <TableCell>
        {brand.adLibraryUrl ? (
          <a
            href={brand.adLibraryUrl}
            target="_blank"
            rel="noreferrer"
            className="text-sm hover:underline"
          >
            Open
          </a>
        ) : (
          "—"
        )}
      </TableCell>
      <TableCell className="text-right tabular-nums">
        {formatNumber(brand.activeAdsCount)}
      </TableCell>
      <TableCell className="text-xs">
        {brand.pageCreationDate ? format(new Date(brand.pageCreationDate), "yyyy-MM-dd") : "—"}
      </TableCell>
      <TableCell className="text-right text-xs tabular-nums">
        {computeAge(brand.pageCreationDate)}
      </TableCell>
      <TableCell className="max-w-[24ch]">
        <SimilarwebCell brand={brand} onSave={onChange} />
      </TableCell>
      <TableCell>
        <Select
          value={brand.folderId ?? "__unfiled__"}
          onValueChange={(v) =>
            startTransition(async () => {
              const r = await moveBrandAction({
                brandId: brand.id,
                folderId: v === "__unfiled__" ? null : v,
              });
              if (!r.ok) toast.error(r.error);
              else {
                toast.success("Moved.");
                onChange();
              }
            })
          }
        >
          <SelectTrigger className="h-7 w-36 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__unfiled__">Unfiled</SelectItem>
            {folders.map((f) => (
              <SelectItem key={f.id} value={f.id}>
                {f.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </TableCell>
      <TableCell className="text-right">
        <div className="flex justify-end gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            disabled={pending}
            title="Refetch"
            onClick={() =>
              startTransition(async () => {
                const r = await refetchBrandAction({ brandId: brand.id });
                if (!r.ok) toast.error(r.error);
                else {
                  toast.success("Refetched.");
                  onChange();
                }
              })
            }
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
          <DeleteBrandButton brand={brand} onDone={onChange} />
        </div>
      </TableCell>
    </TableRow>
  );
}

function SimilarwebCell({ brand, onSave }: { brand: BrandWithFolder; onSave: () => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(brand.similarwebDataManualText ?? "");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <div className="flex items-start gap-1">
        <p className="line-clamp-2 flex-1 whitespace-pre-wrap text-xs text-muted-foreground">
          {brand.similarwebDataManualText ?? <span className="italic">—</span>}
        </p>
        <DialogTrigger asChild>
          <Button variant="ghost" size="icon" className="h-6 w-6">
            <Pencil className="h-3 w-3" />
          </Button>
        </DialogTrigger>
      </div>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>SimilarWeb data — {brand.pageName ?? brand.metaPageId}</DialogTitle>
          <DialogDescription>Free-form text. Stored verbatim.</DialogDescription>
        </DialogHeader>
        <Textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} />
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            onClick={async () => {
              const r = await updateSimilarwebAction({
                brandId: brand.id,
                text: text.trim() ? text : null,
              });
              if (!r.ok) toast.error(r.error);
              else {
                toast.success("Saved.");
                setOpen(false);
                onSave();
              }
            }}
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DeleteBrandButton({ brand, onDone }: { brand: BrandWithFolder; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [alsoBlacklist, setAlsoBlacklist] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="icon" className="h-7 w-7" title="Delete">
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this brand?</AlertDialogTitle>
          <AlertDialogDescription>
            Removes <strong>{brand.pageName ?? brand.metaPageId}</strong> from the brands list.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={alsoBlacklist}
              onCheckedChange={(c) => setAlsoBlacklist(c === true)}
            />
            Also add to blacklist (future searches will skip it)
          </label>
          {alsoBlacklist && (
            <div className="space-y-1">
              <Label className="text-xs">Reason (optional)</Label>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>
          )}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={async () => {
              const r = await deleteBrandAction({
                brandId: brand.id,
                alsoBlacklist,
                reason: reason || undefined,
              });
              if (!r.ok) toast.error(r.error);
              else {
                toast.success(alsoBlacklist ? "Deleted and blacklisted." : "Deleted.");
                onDone();
              }
            }}
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function computeAge(dateStr: string | null): string {
  if (!dateStr) return "—";
  const created = new Date(dateStr);
  if (Number.isNaN(created.getTime())) return "—";
  const days = Math.floor((Date.now() - created.getTime()) / (1000 * 60 * 60 * 24));
  return String(days);
}
