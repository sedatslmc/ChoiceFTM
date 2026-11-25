"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import type { ActionState } from "@/lib/validation/common";
import { deleteModuleAction } from "@/server/module-actions";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";

export function DeleteModule({ id }: { id: string }) {
  const [result, setResult] = useState<ActionState | null>(null);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Modul löschen</CardTitle>
        <CardDescription>Nur möglich, solange es keine Anmeldungen oder Anwesenheiten gibt. Sonst bitte auf „Inaktiv“ setzen.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {result?.message && <Alert tone="error">{result.message}</Alert>}
        <ConfirmButton variant="secondary" className="w-full justify-start" confirmLabel="Endgültig löschen?" onConfirm={async () => setResult(await deleteModuleAction(id))}>
          <Trash2 /> Löschen
        </ConfirmButton>
      </CardContent>
    </Card>
  );
}
