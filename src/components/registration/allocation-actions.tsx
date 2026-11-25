"use client";

import { useState } from "react";
import { CheckCheck, Shuffle } from "lucide-react";
import type { ActionState } from "@/lib/validation/common";
import { allocateYearAction, finalizeYearAction } from "@/server/enrollment-actions";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";

export function AllocationActions({ schoolYearId, phaseOpen, pending }: { schoolYearId: string; phaseOpen: boolean; pending: number }) {
  const [result, setResult] = useState<ActionState | null>(null);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Zuteilung</CardTitle>
        <CardDescription>
          Vergibt freie Plätze in allen Modulen nach Anmeldezeitpunkt, zuerst an die Warteliste. Nach Ende der Anmeldung lassen sich offene Anmeldungen als „nicht zugeteilt“ abschließen.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {result?.message && <Alert tone={result.ok ? "success" : "error"}>{result.message}</Alert>}
        <ConfirmButton className="w-full justify-start" variant="secondary" confirmLabel="Plätze jetzt vergeben?" onConfirm={async () => setResult(await allocateYearAction(schoolYearId))}>
          <Shuffle /> Freie Plätze vergeben{pending ? ` (${pending} offen)` : ""}
        </ConfirmButton>
        <ConfirmButton
          className="w-full justify-start"
          variant="secondary"
          disabled={phaseOpen}
          confirmLabel="Wirklich abschließen?"
          onConfirm={async () => setResult(await finalizeYearAction(schoolYearId))}
        >
          <CheckCheck /> Offene Anmeldungen abschließen
        </ConfirmButton>
        {phaseOpen && <p className="text-xs text-muted-foreground">Abschließen ist erst nach Ende der Anmeldephase möglich.</p>}
      </CardContent>
    </Card>
  );
}
