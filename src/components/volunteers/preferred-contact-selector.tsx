"use client";

import { useState } from "react";
import { Check, Star } from "lucide-react";
import { PreferredContactMethodIcon } from "@/components/volunteers/preferred-contact-method-icon";
import { PREFERRED_CONTACT_OPTIONS } from "@/lib/volunteers/preferred-contact";
import { cn } from "@/lib/utils";
import type { PreferredContactMethod } from "@/lib/types";

interface PreferredContactSelectorProps {
  selectedMethods: PreferredContactMethod[];
  primaryMethod: PreferredContactMethod | null;
  onChange: (next: {
    methods: PreferredContactMethod[];
    primary: PreferredContactMethod | null;
  }) => void;
  legend?: string;
  helperText?: string;
  required?: boolean;
}

export function PreferredContactSelector({
  selectedMethods,
  primaryMethod,
  onChange,
  legend = "Preferred contact methods",
  helperText = "Select one or more ways teammates can reach you, and choose one primary method.",
  required = true,
}: PreferredContactSelectorProps) {
  const [minimumNotice, setMinimumNotice] = useState(false);

  function toggleMethod(method: PreferredContactMethod) {
    const isSelected = selectedMethods.includes(method);

    if (isSelected) {
      if (selectedMethods.length <= 1) {
        setMinimumNotice(true);
        return;
      }
      setMinimumNotice(false);
      const remaining = selectedMethods.filter((item) => item !== method);
      const nextPrimary =
        primaryMethod === method ? (remaining[0] ?? null) : primaryMethod;
      onChange({ methods: remaining, primary: nextPrimary });
      return;
    }

    setMinimumNotice(false);
    const nextMethods = [...selectedMethods, method];
    const nextPrimary = primaryMethod ?? method;
    onChange({ methods: nextMethods, primary: nextPrimary });
  }

  function makePrimary(method: PreferredContactMethod) {
    setMinimumNotice(false);
    const nextMethods = selectedMethods.includes(method)
      ? selectedMethods
      : [method, ...selectedMethods];
    onChange({ methods: nextMethods, primary: method });
  }

  return (
    <fieldset className="space-y-2.5">
      <legend className="text-sm font-medium">
        {legend}
        {required && <span className="ml-0.5 text-destructive" aria-hidden="true">*</span>}
      </legend>
      {helperText && <p className="text-xs text-muted-foreground">{helperText}</p>}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {PREFERRED_CONTACT_OPTIONS.map((entry) => {
          const selected = selectedMethods.includes(entry.value);
          const isPrimary = selected && primaryMethod === entry.value;
          const isOnlySelected = selected && selectedMethods.length === 1;

          return (
            <div
              key={entry.value}
              className={cn(
                "flex flex-col justify-between rounded-lg border transition-colors",
                selected
                  ? "border-primary bg-primary/10"
                  : "border-border bg-background hover:bg-muted/50"
              )}
            >
              <button
                type="button"
                onClick={() => toggleMethod(entry.value)}
                aria-pressed={selected}
                title={
                  isOnlySelected
                    ? "At least one contact method must remain selected"
                    : undefined
                }
                className="flex w-full flex-col items-start gap-1.5 rounded-t-lg p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className={cn(
                      "inline-flex h-8 w-8 items-center justify-center rounded-md",
                      selected
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-foreground"
                    )}
                  >
                    <PreferredContactMethodIcon method={entry.value} />
                  </span>
                  <span
                    className={cn(
                      "inline-flex h-4 w-4 items-center justify-center rounded-full border",
                      selected
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-muted-foreground/40 text-transparent"
                    )}
                    aria-hidden="true"
                  >
                    <Check className="h-3 w-3" />
                  </span>
                </div>
                <span className="text-sm font-semibold">{entry.label}</span>
                <span className="text-xs text-muted-foreground">{entry.subtitle}</span>
              </button>

              {selected && (
                <div className="border-t border-primary/20 px-3 py-1.5">
                  {isPrimary ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[11px] font-medium text-primary-foreground">
                      <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                      Primary
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => makePrimary(entry.value)}
                      className="text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
                    >
                      Set as primary
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {minimumNotice && selectedMethods.length === 1 && (
        <p className="text-xs text-muted-foreground" role="status">
          At least one contact method must stay selected. Select another method first to switch.
        </p>
      )}
      {selectedMethods.length === 0 && (
        <p className="text-xs text-destructive" role="alert">
          Select at least one preferred contact method.
        </p>
      )}
    </fieldset>
  );
}
