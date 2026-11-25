"use client";

import { useMemo, useState, useTransition } from "react";
import { Search, Shuffle, UserPlus } from "lucide-react";
import type { ActionState } from "@/lib/validation/common";
import { ENROLLMENT_STATUS_LABELS } from "@/lib/enrollments-ui";
import { allocateModuleAction, assignStudentAction, setEnrollmentStatusAction } from "@/server/enrollment-actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Input, Select } from "@/components/ui/input";

const MANUAL = ["ASSIGNED", "WAITLISTED", "NOT_ASSIGNED", "WITHDRAWN"] as const;

/** Statusauswahl pro Anmeldung (nur Administration). */
export function EnrollmentStatusSelect({ enrollmentId, status }: { enrollmentId: string; status: keyof typeof ENROLLMENT_STATUS_LABELS }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <Select
        aria-label="Status ändern"
        className="h-8 w-40 text-xs"
        value={status}
        disabled={pending}
        onChange={(ev) =>
          start(async () => {
            const r = await setEnrollmentStatusAction(enrollmentId, ev.target.value as (typeof MANUAL)[number]);
            setError(r.ok ? null : (r.message ?? null));
          })
        }
      >
        {status === "REGISTERED" && <option value="REGISTERED">{ENROLLMENT_STATUS_LABELS.REGISTERED}</option>}
        {MANUAL.map((s) => (
          <option key={s} value={s}>
            {ENROLLMENT_STATUS_LABELS[s]}
          </option>
        ))}
      </Select>
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}

type Student = { id: string; name: string; className: string | null };

/** Schüler suchen und direkt zuordnen, Plätze nach Anmeldezeit vergeben. */
export function ParticipantAdmin({ moduleId, students, pending }: { moduleId: string; students: Student[]; pending: number }) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<ActionState | null>(null);
  const [busy, start] = useTransition();
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return students.filter((s) => `${s.name} ${s.className ?? ""}`.toLowerCase().includes(q)).slice(0, 8);
  }, [query, students]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Zuteilung</CardTitle>
        <CardDescription>Schüler direkt zuordnen oder offene Anmeldungen nach Anmeldezeit auf die freien Plätze verteilen.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {result?.message && <Alert tone={result.ok ? "success" : "error"}>{result.message}</Alert>}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(ev) => setQuery(ev.target.value)} placeholder="Schüler suchen (Name oder Klasse) …" className="pl-9" aria-label="Schüler suchen" />
        </div>
        {matches.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {matches.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="min-w-0 truncate">
                  {s.name} <span className="text-muted-foreground">{s.className}</span>
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() =>
                    start(async () => {
                      setResult(await assignStudentAction(moduleId, s.id));
                      setQuery("");
                    })
                  }
                >
                  <UserPlus /> Zuordnen
                </Button>
              </li>
            ))}
          </ul>
        )}
        {query.trim().length >= 2 && matches.length === 0 && <p className="text-sm text-muted-foreground">Keine passenden Schüler (bereits angemeldete werden nicht angezeigt).</p>}
        <ConfirmButton variant="secondary" className="w-full justify-start" confirmLabel="Plätze jetzt vergeben?" onConfirm={async () => setResult(await allocateModuleAction(moduleId))}>
          <Shuffle /> Freie Plätze vergeben{pending ? ` (${pending} offen)` : ""}
        </ConfirmButton>
      </CardContent>
    </Card>
  );
}
