import { CalendarClock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { HelpRequest } from "@/lib/types";
import { cn } from "@/lib/utils";

export function NeedsClinicDateFlag({
  helpRequest,
  className,
}: {
  helpRequest: Pick<HelpRequest, "needs_clinic_date">;
  className?: string;
}) {
  if (!helpRequest.needs_clinic_date) return null;

  return (
    <Badge
      variant="outline"
      className={cn(
        "gap-1 whitespace-nowrap border-highlight-border bg-highlight-muted text-highlight-muted-foreground dark:border-highlight dark:bg-highlight/40 dark:text-highlight-foreground",
        className
      )}
    >
      <CalendarClock className="h-3 w-3" />
      Needs Clinic Date
    </Badge>
  );
}
