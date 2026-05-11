"use client";
import * as React from "react";
import { format } from "date-fns";
import { Calendar as CalendarIcon, X } from "lucide-react";
import type { DateRange } from "react-day-picker";

import { cn } from "@/lib/utils";
import { Button } from "./button";
import { Calendar } from "./calendar";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

export interface DateRangePickerProps {
  value?: DateRange | undefined;
  onChange?: (range: DateRange | undefined) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  /** Number of months shown side-by-side; 2 is friendlier for range selection. */
  numberOfMonths?: number;
}

/**
 * shadcn-style date range picker — Popover + Calendar in `mode="range"`. Emits
 * `undefined` when both sides are cleared so callers can branch cleanly.
 */
export function DateRangePicker({
  value,
  onChange,
  placeholder = "Pick a date range",
  className,
  disabled,
  numberOfMonths = 2,
}: DateRangePickerProps) {
  const label = React.useMemo(() => {
    if (!value?.from) return placeholder;
    if (!value.to) return format(value.from, "MMM d, yyyy");
    return `${format(value.from, "MMM d, yyyy")} – ${format(value.to, "MMM d, yyyy")}`;
  }, [value, placeholder]);

  return (
    <div className={cn("flex items-center gap-1", className)}>
      <Popover>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            disabled={disabled}
            className={cn(
              "flex-1 justify-start text-left font-normal",
              !value?.from && "text-muted-foreground",
            )}
          >
            <CalendarIcon className="mr-2 h-4 w-4" />
            {label}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="range"
            selected={value}
            onSelect={onChange}
            numberOfMonths={numberOfMonths}
            defaultMonth={value?.from ?? new Date()}
          />
        </PopoverContent>
      </Popover>
      {value?.from && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-9 w-9"
          aria-label="Clear date range"
          onClick={() => onChange?.(undefined)}
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      )}
    </div>
  );
}

/** Convert a DateRange to ISO YYYY-MM-DD tuple for serialization. */
export function dateRangeToIsoTuple(range: DateRange | undefined): [string, string] | undefined {
  if (!range?.from || !range.to) return undefined;
  return [toIso(range.from), toIso(range.to)];
}

function toIso(d: Date): string {
  // Local-date ISO: avoid UTC shift moving us a day.
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
