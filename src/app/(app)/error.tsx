"use client";

import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

/** Fehlerseite innerhalb der App: Navigation bleibt erhalten, die Seite kann neu geladen werden. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <Card className="mx-auto mt-8 max-w-lg p-8 text-center">
      <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-danger-soft text-danger">
        <TriangleAlert className="size-5" />
      </span>
      <h1 className="text-lg font-semibold">Da ist etwas schiefgelaufen</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Die Seite konnte nicht geladen werden. Bitte versuche es noch einmal. Bleibt der Fehler, gib der Administration diese Kennung weiter:
      </p>
      {error.digest && <p className="mt-2 font-mono text-xs text-muted-foreground">{error.digest}</p>}
      <Button className="mt-6" onClick={reset}>
        Erneut versuchen
      </Button>
    </Card>
  );
}
