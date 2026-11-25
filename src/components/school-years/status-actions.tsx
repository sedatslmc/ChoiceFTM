"use client";

import { useState, useTransition } from "react";
import { Archive, Pause, Play } from "lucide-react";
import type { ActionState } from "@/lib/validation/common";
import { setSchoolYearStatusAction } from "@/server/school-year-actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function SchoolYearStatusActions({ id, status }: { id: string; status: "NEW" | "ACTIVE" | "INACTIVE" | "ARCHIVED" }) {
  const [result, setResult] = useState<ActionState | null>(null);
  const [pending, start] = useTransition();
  const run = (s: "ACTIVE" | "INACTIVE" | "ARCHIVED") => start(async () => setResult(await setSchoolYearStatusAction(id, s)));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Status</CardTitle>
        <CardDescription>Das aktive Schuljahr gilt für Dashboards, Module und Anmeldungen.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {result?.message && <Alert tone={result.ok ? "success" : "error"}>{result.message}</Alert>}
        {status !== "ACTIVE" && (
          <Button className="w-full justify-start" disabled={pending} onClick={() => run("ACTIVE")}>
            <Play /> Aktivieren
          </Button>
        )}
        {status === "ACTIVE" && (
          <Button variant="secondary" className="w-full justify-start" disabled={pending} onClick={() => run("INACTIVE")}>
            <Pause /> Deaktivieren
          </Button>
        )}
        {(status === "INACTIVE" || status === "NEW") && (
          <Button variant="secondary" className="w-full justify-start" disabled={pending} onClick={() => run("ARCHIVED")}>
            <Archive /> Archivieren
          </Button>
        )}
        {status === "ARCHIVED" && <p className="text-xs text-muted-foreground">Archivierte Schuljahre bleiben mit allen Daten erhalten und können wieder aktiviert werden.</p>}
      </CardContent>
    </Card>
  );
}
