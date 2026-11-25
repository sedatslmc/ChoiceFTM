"use client";

import { useState, useTransition } from "react";
import { Check, LogOut, UserPlus } from "lucide-react";
import type { ActionState } from "@/lib/validation/common";
import { ENROLLMENT_STATUS_LABELS, ENROLLMENT_STATUS_TONES } from "@/lib/enrollments-ui";
import { enrollAction, withdrawAction } from "@/server/enrollment-actions";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { cn } from "@/lib/utils";

type Status = keyof typeof ENROLLMENT_STATUS_LABELS;

/**
 * Anmeldung bzw. Abmeldung für Schüler. Die Anmeldung ist verbindlich und
 * wird deshalb mit einem zweiten Klick bestätigt.
 */
export function EnrollButton({
  moduleId,
  status,
  registrationOpen,
  full,
  waitlistEnabled,
  canWithdraw,
  className,
}: {
  moduleId: string;
  status: Status | null;
  registrationOpen: boolean;
  full: boolean;
  waitlistEnabled: boolean;
  canWithdraw: boolean;
  className?: string;
}) {
  const [result, setResult] = useState<ActionState | null>(null);
  const [, start] = useTransition();
  const active = status === "ASSIGNED" || status === "REGISTERED" || status === "WAITLISTED";

  return (
    <div className={cn("space-y-2", className)}>
      {result?.message && <Alert tone={result.ok ? "success" : "error"}>{result.message}</Alert>}
      {active ? (
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={ENROLLMENT_STATUS_TONES[status]} className="py-1">
            <Check className="size-3.5" /> {ENROLLMENT_STATUS_LABELS[status]}
          </Badge>
          {(canWithdraw || status === "WAITLISTED") && (
            <ConfirmButton
              size="sm"
              variant="ghost"
              confirmLabel="Wirklich abmelden?"
              onConfirm={async () => start(async () => setResult(await withdrawAction(moduleId)))}
            >
              <LogOut /> {status === "WAITLISTED" ? "Warteliste verlassen" : "Abmelden"}
            </ConfirmButton>
          )}
        </div>
      ) : status === "NOT_ASSIGNED" ? (
        <Badge tone="danger">Nicht zugeteilt</Badge>
      ) : !registrationOpen ? (
        <p className="text-sm text-muted-foreground">Anmeldung derzeit nicht möglich</p>
      ) : full && !waitlistEnabled ? (
        <Badge tone="neutral">Ausgebucht</Badge>
      ) : (
        <ConfirmButton
          className="w-full sm:w-auto"
          variant={full ? "secondary" : "primary"}
          confirmLabel="Verbindlich anmelden?"
          onConfirm={async () => setResult(await enrollAction(moduleId))}
        >
          <UserPlus /> {full ? "Auf die Warteliste" : "Anmelden"}
        </ConfirmButton>
      )}
    </div>
  );
}
