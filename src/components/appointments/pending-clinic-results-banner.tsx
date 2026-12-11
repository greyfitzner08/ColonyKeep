"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  LogClinicResultDialog,
  type ClinicResultAppointment,
} from "@/components/appointments/log-clinic-result-dialog";
import { formatDate } from "@/lib/utils";

interface PendingClinicResultsBannerProps {
  appointments: ClinicResultAppointment[];
}

export function PendingClinicResultsBanner({ appointments }: PendingClinicResultsBannerProps) {
  const [target, setTarget] = useState<ClinicResultAppointment | null>(null);

  if (appointments.length === 0) {
    return null;
  }

  return (
    <>
      <Card className="border-warning-border bg-warning-muted/80 dark:border-warning dark:bg-warning/30">
        <CardContent className="py-4 space-y-3">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 shrink-0 text-warning mt-0.5" />
            <div className="space-y-1">
              <p className="font-medium text-warning-muted-foreground dark:text-warning-foreground">
                {appointments.length === 1
                  ? "Log clinic results for your appointment"
                  : `${appointments.length} appointments need clinic results`}
              </p>
              <p className="text-sm text-warning-muted-foreground/90 dark:text-warning-foreground/90">
                The day after a reserved appointment, record the same cat details as when adding a
                tracked cat — name, gender, colors, microchip, medical notes, age, and foster plan.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {appointments.map((appointment) => (
              <div
                key={appointment.id}
                className="flex flex-col gap-2 rounded-md border border-warning-border/80 bg-background/80 px-3 py-2 sm:flex-row sm:items-center sm:justify-between dark:border-warning/60"
              >
                <div className="text-sm">
                  <p className="font-medium">
                    {appointment.case_number ?? "Case"} · {appointment.clinic_name}
                  </p>
                  <p className="text-muted-foreground">
                    {formatDate(appointment.date)}
                    {appointment.cat_name ? ` · ${appointment.cat_name}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {appointment.help_request_id && (
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/case/${appointment.help_request_id}`}>Open case</Link>
                    </Button>
                  )}
                  <Button size="sm" onClick={() => setTarget(appointment)}>
                    Log results
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <LogClinicResultDialog appointment={target} onOpenChange={(open) => !open && setTarget(null)} />
    </>
  );
}
