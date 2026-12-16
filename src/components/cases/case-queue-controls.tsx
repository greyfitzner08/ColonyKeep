"use client";

import { ChevronDown, LayoutGrid, Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { INTAKE_SORT_OPTIONS, type IntakeSortKey } from "@/lib/cases/sort-intake-cases";
import type { CaseViewMode } from "@/components/cases/case-queue-view";
import { cn } from "@/lib/utils";

interface CaseQueueControlsProps {
  view: CaseViewMode;
  sort: IntakeSortKey;
  onViewChange: (view: CaseViewMode) => void;
  onSortChange: (sort: IntakeSortKey) => void;
}

export function CaseQueueControls({
  view,
  sort,
  onViewChange,
  onSortChange,
}: CaseQueueControlsProps) {
  return (
    <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center">
      <div className="flex h-9 w-full items-center gap-0.5 rounded-md border bg-background p-0.5 sm:w-fit">
        <Button
          type="button"
          size="sm"
          variant={view === "cards" ? "secondary" : "ghost"}
          className={cn(
            "h-8 flex-1 gap-1.5 px-2.5 sm:flex-none",
            view === "cards" && "shadow-none"
          )}
          onClick={() => onViewChange("cards")}
        >
          <LayoutGrid className="h-3.5 w-3.5" />
          Cards
        </Button>
        <Button
          type="button"
          size="sm"
          variant={view === "table" ? "secondary" : "ghost"}
          className={cn(
            "h-8 flex-1 gap-1.5 px-2.5 sm:flex-none",
            view === "table" && "shadow-none"
          )}
          onClick={() => onViewChange("table")}
        >
          <Table2 className="h-3.5 w-3.5" />
          Table
        </Button>
      </div>

      {/* Native picker on mobile ensures smooth OS scrolling across all sort options. */}
      <div className="relative w-full sm:hidden">
        <select
          aria-label="Sort cases by"
          value={sort}
          onChange={(event) => onSortChange(event.target.value as IntakeSortKey)}
          className="flex h-9 w-full appearance-none rounded-md border border-input bg-background px-3 py-1.5 pr-9 text-base ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring"
        >
          {INTAKE_SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 opacity-50"
          aria-hidden
        />
      </div>

      <div className="hidden sm:block">
        <Select value={sort} onValueChange={(value) => onSortChange(value as IntakeSortKey)}>
          <SelectTrigger className="h-9 w-[200px]">
            <SelectValue placeholder="Sort by" />
          </SelectTrigger>
          <SelectContent>
            {INTAKE_SORT_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
