"use client";

import { useMemo, useState } from "react";
import { Cake, Check, ChevronLeft, ChevronRight, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  birthdayDisplayName,
  birthdayPersonKey,
  birthdaysInMonth,
  birthdaysOnCalendarDay,
  formatBirthdayMonthDay,
  getMonthGrid,
  getWeekDays,
  isPartnerBirthday,
  startOfWeekSunday,
  upcomingBirthdayDayGroups,
  type BirthdayPerson,
} from "@/lib/team-feed/birthdays";
import { cn, formatDate } from "@/lib/utils";

type CalendarView = "month" | "week" | "list";

interface BirthdayCalendarDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  people: BirthdayPerson[];
  canCopyEmails?: boolean;
}

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function emailsForPeople(people: BirthdayPerson[]): string[] {
  const seen = new Set<string>();
  const emails: string[] = [];
  for (const person of people) {
    const email = person.email?.trim();
    if (!email) continue;
    const key = email.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    emails.push(email);
  }
  return emails;
}

function CopyDayEmailsButton({
  people,
  dayLabel,
  copied,
  onCopied,
}: {
  people: BirthdayPerson[];
  dayLabel: string;
  copied: boolean;
  onCopied: () => void;
}) {
  const emails = emailsForPeople(people);
  if (emails.length === 0) return null;

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="absolute right-1.5 top-1.5 h-7 w-7 text-highlight-muted-foreground hover:bg-highlight-muted/80 hover:text-highlight-muted-foreground"
      aria-label={copied ? `Copied email for ${dayLabel}` : `Copy email for ${dayLabel}`}
      title={copied ? "Copied" : "Copy email"}
      onClick={() => {
        void navigator.clipboard.writeText(emails.join(", ")).then(onCopied);
      }}
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
    </Button>
  );
}

function BirthdayNameChip({
  person,
  label,
  wrap = false,
  className,
}: {
  person: BirthdayPerson;
  label?: string;
  wrap?: boolean;
  className?: string;
}) {
  const partner = isPartnerBirthday(person);
  const name = label ?? birthdayDisplayName(person);

  return (
    <span
      title={partner ? `Community partner · ${name}` : name}
      className={cn(
        "inline-flex max-w-full items-center rounded-md border px-2 py-0.5",
        "text-xs font-medium leading-snug",
        partner
          ? "border-info-border bg-info-muted text-info-muted-foreground"
          : "border-highlight-border bg-highlight-muted text-highlight-muted-foreground",
        wrap ? "whitespace-normal text-left" : "whitespace-nowrap",
        className
      )}
    >
      <span className={wrap ? "break-words" : "truncate"}>{name}</span>
    </span>
  );
}

export function BirthdayCalendarDialog({
  open,
  onOpenChange,
  people,
  canCopyEmails = false,
}: BirthdayCalendarDialogProps) {
  const today = useMemo(() => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    return date;
  }, []);

  const [view, setView] = useState<CalendarView>("list");
  const [monthCursor, setMonthCursor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [weekCursor, setWeekCursor] = useState(() => startOfWeekSunday(today));

  const monthLabel = monthCursor.toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });

  const weekDays = useMemo(() => getWeekDays(weekCursor), [weekCursor]);
  const weekLabel = `${formatDate(weekDays[0])} – ${formatDate(weekDays[6])}`;
  const weekDaysWithBirthdays = useMemo(
    () => weekDays.filter((day) => birthdaysOnCalendarDay(people, day).length > 0),
    [weekDays, people]
  );

  const monthGrid = useMemo(
    () => getMonthGrid(monthCursor.getFullYear(), monthCursor.getMonth()),
    [monthCursor]
  );

  const monthBirthdays = useMemo(
    () => birthdaysInMonth(people, monthCursor.getFullYear(), monthCursor.getMonth()),
    [people, monthCursor]
  );

  const listGroups = useMemo(() => upcomingBirthdayDayGroups(people, today), [people, today]);
  const partnerCount = people.filter(isPartnerBirthday).length;
  const [copiedDay, setCopiedDay] = useState<string | null>(null);

  function markDayCopied(dayKey: string) {
    setCopiedDay(dayKey);
    window.setTimeout(() => setCopiedDay((current) => (current === dayKey ? null : current)), 2000);
  }

  function shiftMonth(delta: number) {
    setMonthCursor((current) => new Date(current.getFullYear(), current.getMonth() + delta, 1));
  }

  function shiftWeek(delta: number) {
    setWeekCursor((current) => {
      const next = new Date(current);
      next.setDate(current.getDate() + delta * 7);
      return next;
    });
  }

  function isToday(date: Date): boolean {
    return (
      date.getFullYear() === today.getFullYear() &&
      date.getMonth() === today.getMonth() &&
      date.getDate() === today.getDate()
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Cake className="h-5 w-5 text-highlight-foreground" />
            Team birthdays
          </DialogTitle>
          <DialogDescription>
            Month and day only — birth years stay private. Team volunteers are pink. Community
            partners with a saved birthday are blue as Name | Organization.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-md border p-0.5">
            <Button
              type="button"
              size="sm"
              variant={view === "list" ? "default" : "ghost"}
              className="h-8"
              onClick={() => setView("list")}
            >
              List
            </Button>
            <Button
              type="button"
              size="sm"
              variant={view === "month" ? "default" : "ghost"}
              className="h-8"
              onClick={() => setView("month")}
            >
              Month
            </Button>
            <Button
              type="button"
              size="sm"
              variant={view === "week" ? "default" : "ghost"}
              className="h-8"
              onClick={() => setView("week")}
            >
              Week
            </Button>
          </div>

          {view !== "list" && (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="h-8 w-8"
                onClick={() => (view === "month" ? shiftMonth(-1) : shiftWeek(-1))}
                aria-label={view === "month" ? "Previous month" : "Previous week"}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="min-w-[10rem] text-center text-sm font-medium">
                {view === "month" ? monthLabel : weekLabel}
              </span>
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="h-8 w-8"
                onClick={() => (view === "month" ? shiftMonth(1) : shiftWeek(1))}
                aria-label={view === "month" ? "Next month" : "Next week"}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>

        {view === "list" ? (
          <div className="space-y-2">
            {listGroups.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No birthdays on file yet. They appear here as volunteers add theirs, or when a
                community partner contact has a birthday.
              </p>
            ) : (
              <>
                <p className="text-xs text-muted-foreground">
                  {listGroups.reduce((sum, group) => sum + group.people.length, 0)} upcoming
                  birthday{listGroups.length === 1 ? "" : "s"} · next 12 months
                  {partnerCount > 0
                    ? ` · ${partnerCount} community partner${partnerCount === 1 ? "" : "s"}`
                    : " · save a birthday on a community partner contact to see blue Name | Organization pills"}
                </p>
                {listGroups.map((group) => {
                  const dayKey = group.date.toISOString();
                  return (
                  <div
                    key={dayKey}
                    className={cn(
                      "relative flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-start sm:gap-4",
                      canCopyEmails && "pr-10",
                      isToday(group.date) && "border-highlight-border bg-highlight-muted/40"
                    )}
                  >
                    {canCopyEmails && (
                      <CopyDayEmailsButton
                        people={group.people}
                        dayLabel={formatDate(group.date)}
                        copied={copiedDay === dayKey}
                        onCopied={() => markDayCopied(dayKey)}
                      />
                    )}
                    <div className="flex shrink-0 items-baseline gap-2 sm:w-40 sm:flex-col sm:gap-0.5">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {group.date.toLocaleDateString(undefined, { weekday: "short" })}
                      </p>
                      <p
                        className={cn(
                          "text-sm font-semibold",
                          isToday(group.date) && "text-highlight-muted-foreground"
                        )}
                      >
                        {formatDate(group.date)}
                      </p>
                    </div>
                    <ul
                      className="flex min-w-0 flex-1 flex-wrap gap-1.5"
                      aria-label={`Birthdays on ${formatDate(group.date)}`}
                    >
                      {group.people.map((person) => (
                        <li key={birthdayPersonKey(person)} className="min-w-0 max-w-full">
                          <BirthdayNameChip person={person} wrap />
                        </li>
                      ))}
                    </ul>
                  </div>
                  );
                })}
              </>
            )}
          </div>
        ) : view === "month" ? (
          <div className="space-y-3">
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-muted-foreground">
              {WEEKDAY_LABELS.map((label) => (
                <div key={label}>{label}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {monthGrid.map(({ date, inMonth }) => {
                const dayBirthdays = birthdaysOnCalendarDay(people, date);
                return (
                  <div
                    key={date.toISOString()}
                    className={cn(
                      "min-h-[5.5rem] rounded-md border p-1.5 text-left",
                      inMonth ? "bg-background" : "bg-muted/30 text-muted-foreground",
                      isToday(date) && "border-highlight-border ring-1 ring-highlight-border"
                    )}
                  >
                    <p className={cn("text-xs font-medium", isToday(date) && "text-highlight-muted-foreground")}>
                      {date.getDate()}
                    </p>
                    <div className="mt-1 flex flex-col gap-0.5">
                      {dayBirthdays.slice(0, 2).map((person) => (
                        <BirthdayNameChip
                          key={birthdayPersonKey(person)}
                          person={person}
                          className="px-1 py-0 text-[10px]"
                        />
                      ))}
                      {dayBirthdays.length > 2 && (
                        <p className="text-[10px] text-muted-foreground">+{dayBirthdays.length - 2}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {monthBirthdays.length > 0 && (
              <div className="rounded-md border bg-muted/20 p-3">
                <p className="mb-2 text-xs font-medium text-muted-foreground">
                  All birthdays in {monthLabel}
                </p>
                <div className="flex flex-wrap gap-2">
                  {monthBirthdays.map((person) => (
                    <BirthdayNameChip
                      key={birthdayPersonKey(person)}
                      person={person}
                      label={`${birthdayDisplayName(person)} · ${formatBirthdayMonthDay(person.birthday)}`}
                      wrap
                      className="rounded-full px-2.5 py-1"
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {weekDaysWithBirthdays.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No birthdays this week.
              </p>
            ) : (
              weekDaysWithBirthdays.map((day) => {
                const dayBirthdays = birthdaysOnCalendarDay(people, day);
                const dayKey = day.toISOString();
                return (
                  <div
                    key={dayKey}
                    className={cn(
                      "relative flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-start sm:gap-4",
                      canCopyEmails && "pr-10",
                      isToday(day) && "border-highlight-border bg-highlight-muted/40"
                    )}
                  >
                    {canCopyEmails && (
                      <CopyDayEmailsButton
                        people={dayBirthdays}
                        dayLabel={formatDate(day)}
                        copied={copiedDay === dayKey}
                        onCopied={() => markDayCopied(dayKey)}
                      />
                    )}
                    <div className="flex shrink-0 items-baseline gap-2 sm:w-36 sm:flex-col sm:gap-0.5">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {day.toLocaleDateString(undefined, { weekday: "short" })}
                      </p>
                      <p className={cn("text-sm font-semibold", isToday(day) && "text-highlight-muted-foreground")}>
                        {formatDate(day)}
                      </p>
                    </div>
                    <div className="min-w-0 flex-1">
                      <ul className="flex flex-wrap gap-1.5" aria-label={`Birthdays on ${formatDate(day)}`}>
                        {dayBirthdays.map((person) => (
                          <li
                            key={birthdayPersonKey(person)}
                            className="min-w-0 max-w-full"
                          >
                            <BirthdayNameChip person={person} wrap />
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
