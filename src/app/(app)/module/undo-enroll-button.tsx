"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Undo2 } from "lucide-react";
import { undoEnrollAction } from "@/server/module-actions";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/app/toast";
import { formatDateTime } from "@/lib/utils";

/**
 * Selbst wieder abmelden, solange die Anmeldung noch nicht verbindlich ist (siehe undoEnrollDeadline):
 * bis zum Anmeldeschluss (`windowEnd`, Schul-Uhr) bzw. in den ersten Minuten nach einer Nachmeldung
 * mit Countdown. Verschwindet, sobald die Frist (`until`, echte Zeit) vorbei ist.
 */
export function UndoEnrollButton({ moduleId, until, windowEnd }: { moduleId: string; until: number; windowEnd: number | null }) {
  const [pending, start] = useTransition();
  const [left, setLeft] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    const tick = () => setLeft(Math.max(0, until - Date.now()));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [until]);

  if (left === 0 && !error) return null;
  const m = left === null ? null : Math.floor(left / 60000);
  const s = left === null ? null : Math.floor((left % 60000) / 1000);

  return (
    <span className="flex flex-col items-start gap-1">
      <Button
        size="sm"
        variant="secondary"
        disabled={pending || left === 0}
        onClick={() =>
          start(async () => {
            const r = await undoEnrollAction(moduleId);
            if (r.ok) {
              toast(r.message);
              setError(null);
            } else setError(r.message);
            router.refresh();
          })
        }
      >
        {pending ? <Loader2 className="animate-spin" /> : <Undo2 />}
        Wieder abmelden
      </Button>
      {error ? (
        <span role="status" className="text-xs text-danger">
          {error}
        </span>
      ) : (
        <span className="text-xs text-muted-foreground">
          {windowEnd !== null
            ? `Abmelden möglich bis ${formatDateTime(windowEnd)}`
            : `Versehentlich angemeldet? Noch ${m === null ? "kurz" : `${m}:${String(s).padStart(2, "0")} Min.`} möglich`}
        </span>
      )}
    </span>
  );
}
