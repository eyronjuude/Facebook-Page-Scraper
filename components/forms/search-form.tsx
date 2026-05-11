"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { DateRange } from "react-day-picker";
import { toast } from "sonner";
import { Loader2, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DateRangePicker, dateRangeToIsoTuple } from "@/components/ui/date-range-picker";
import { submitSearch } from "@/server/actions";
import { SearchSubmissionSchema, type SearchSubmission } from "@/lib/validators";
import {
  SEARCH_TYPE_OPTIONS,
  ORDER_BY_OPTIONS,
  SITE_TYPE_OPTIONS,
  type CodeOption,
} from "@/lib/constants/options";
import { LANGUAGE_OPTIONS } from "@/lib/constants/languages";

interface Props {
  folders: { id: string; name: string }[];
}

export function SearchForm({ folders }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [creatingNewFolder, setCreatingNewFolder] = useState(false);
  const [seenRange, setSeenRange] = useState<DateRange | undefined>();
  const [createdRange, setCreatedRange] = useState<DateRange | undefined>();

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<SearchSubmission>({
    resolver: zodResolver(SearchSubmissionSchema),
    defaultValues: {
      siteType: "facebook",
      searchType: "texts",
      details: true,
      countries: [],
    },
  });

  const onSubmit = handleSubmit((values) => {
    const payload: SearchSubmission = {
      ...values,
      seenBetween: dateRangeToIsoTuple(seenRange),
      createdBetween: dateRangeToIsoTuple(createdRange),
    };
    startTransition(async () => {
      const res = await submitSearch(payload);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Search queued.");
      router.refresh();
    });
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Search className="h-4 w-4" /> New AdSpy search
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <Field label="Keyword" error={errors.keyword?.message}>
            <Input placeholder="vitamins, dresses, …" {...register("keyword")} />
          </Field>

          <Field label="Language">
            <CodeSelect
              options={LANGUAGE_OPTIONS}
              placeholder="Any"
              onValueChange={(v) => setValue("language", v as SearchSubmission["language"])}
            />
          </Field>

          <Field label="Site type">
            <CodeSelect
              options={SITE_TYPE_OPTIONS}
              defaultValue="facebook"
              onValueChange={(v) => setValue("siteType", v as SearchSubmission["siteType"])}
            />
          </Field>

          <Field label="Search type">
            <CodeSelect
              options={SEARCH_TYPE_OPTIONS}
              defaultValue="texts"
              onValueChange={(v) => setValue("searchType", v as SearchSubmission["searchType"])}
            />
          </Field>

          <Field label="Order by">
            <CodeSelect
              options={ORDER_BY_OPTIONS}
              placeholder="default"
              onValueChange={(v) => setValue("orderBy", v as SearchSubmission["orderBy"])}
            />
          </Field>

          <Field label="Folder">
            {creatingNewFolder ? (
              <Input
                placeholder="New folder name"
                onChange={(e) => setValue("newFolderName", e.target.value)}
              />
            ) : (
              <Select
                onValueChange={(v) => {
                  if (v === "__new__") {
                    setCreatingNewFolder(true);
                    setValue("folderId", undefined);
                  } else {
                    setValue("folderId", v);
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="No folder" />
                </SelectTrigger>
                <SelectContent>
                  {folders.map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {f.name}
                    </SelectItem>
                  ))}
                  <SelectItem value="__new__">+ Create new folder…</SelectItem>
                </SelectContent>
              </Select>
            )}
          </Field>

          <Field
            label="Audience age range (18–64, optional)"
            error={errors.ageMin?.message ?? errors.ageMax?.message}
          >
            <div className="flex items-center gap-2">
              <Input type="number" placeholder="min" min={18} max={64} {...register("ageMin")} />
              <span className="text-xs text-muted-foreground">to</span>
              <Input type="number" placeholder="max" min={18} max={64} {...register("ageMax")} />
            </div>
            <p className="text-[11px] text-muted-foreground">
              Leave blank to skip. Min only → that age and above. Both → bounded range.
            </p>
          </Field>

          <Field label="Ad seen between">
            <DateRangePicker value={seenRange} onChange={setSeenRange} />
          </Field>

          <Field label="Ad created between">
            <DateRangePicker value={createdRange} onChange={setCreatedRange} />
          </Field>

          <Field label="Page cap (optional)" error={errors.pageCap?.message}>
            <Input
              type="number"
              min={1}
              step={1}
              placeholder="No cap — paginate until AdSpy exhausts"
              {...register("pageCap")}
            />
            <p className="text-[11px] text-muted-foreground">
              Leave blank to run uncapped. A positive integer caps the search at that many AdSpy
              pages (≈ N × 10 ads). Long uncapped runs automatically resume across multiple cron
              ticks.
            </p>
          </Field>

          <Field label="Details (include Pages/Offers)" inline>
            <Switch defaultChecked onCheckedChange={(c) => setValue("details", c)} />
          </Field>

          <Field label="Notes" full>
            <Textarea
              rows={2}
              placeholder="Optional notes for the audit trail"
              {...register("notes")}
            />
          </Field>

          <div className="flex justify-end md:col-span-2 lg:col-span-3">
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Start Search
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

/** Select that renders each option as `Label (code)` with monospaced code. */
function CodeSelect({
  options,
  defaultValue,
  placeholder,
  onValueChange,
}: {
  options: readonly CodeOption[];
  defaultValue?: string;
  placeholder?: string;
  onValueChange: (value: string) => void;
}) {
  const selectedLabel = useMemo(() => {
    return options.find((o) => o.value === defaultValue)?.label;
  }, [options, defaultValue]);
  return (
    <Select defaultValue={defaultValue} onValueChange={onValueChange}>
      <SelectTrigger>
        <SelectValue placeholder={placeholder ?? selectedLabel ?? "Select…"} />
      </SelectTrigger>
      <SelectContent>
        {options.map((opt) => (
          <SelectItem key={opt.value} value={opt.value}>
            <span className="flex items-center gap-2">
              <span>{opt.label}</span>
              <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px] text-muted-foreground">
                {opt.value}
              </code>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function Field({
  label,
  error,
  children,
  inline,
  full,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
  inline?: boolean;
  full?: boolean;
}) {
  return (
    <div className={full ? "space-y-2 md:col-span-2 lg:col-span-3" : "space-y-2"}>
      <div className={inline ? "flex items-center justify-between gap-3" : ""}>
        <Label>{label}</Label>
        {inline && children}
      </div>
      {!inline && children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
