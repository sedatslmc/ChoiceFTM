"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { enrollAction } from "@/server/module-actions";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/app/toast";

/**
 * Anmeldung eines Schülers mit Rückmeldung. Bis zum Anmeldeschluss (bzw. kurz nach einer Nachmeldung)
 * kann er sich selbst wieder abmelden, danach nur noch Lehrperson, Klassenvorstand oder Administration.
 */
export function EnrollButton({ moduleId, disabled, hint }: { moduleId: string; disabled?: boolean; hint?: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const router = useRouter();
  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        size="sm"
        variant="primary"
        disabled={pending || disabled}
        onClick={() =>
          start(async () => {
            const r = await enrollAction(moduleId);
            // Erfolg als Toast: der Knopf verschwindet nach dem Neuladen oft (z. B. in der Liste),
            // die Bestätigung soll trotzdem sichtbar bleiben. Fehler bleiben direkt am Knopf.
            if (r.ok) {
              toast(r.message);
              setMsg(null);
            } else setMsg(r);
            router.refresh();
          })
        }
      >
        {pending && <Loader2 className="animate-spin" />}
        Anmelden
      </Button>
      {hint && !msg && <span className="text-xs text-muted-foreground">Ab Anmeldeschluss verbindlich für das ganze Semester</span>}
      {msg && (
        <span role="status" className={msg.ok ? "text-xs text-success" : "text-xs text-danger"}>
          {msg.message}
        </span>
      )}
    </div>
  );
}
