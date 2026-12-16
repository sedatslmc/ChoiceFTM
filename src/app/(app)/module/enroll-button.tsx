"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { enrollAction, withdrawAction } from "@/server/module-actions";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/app/toast";

/** An- bzw. Abmelden eines Schülers mit Rückmeldung. */
export function EnrollButton({ moduleId, enrolled, disabled }: { moduleId: string; enrolled: boolean; disabled?: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const router = useRouter();
  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        size="sm"
        variant={enrolled ? "secondary" : "primary"}
        disabled={pending || disabled}
        onClick={() =>
          start(async () => {
            const r = await (enrolled ? withdrawAction(moduleId) : enrollAction(moduleId));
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
        {enrolled ? "Abmelden" : "Anmelden"}
      </Button>
      {msg && (
        <span role="status" className={msg.ok ? "text-xs text-success" : "text-xs text-danger"}>
          {msg.message}
        </span>
      )}
    </div>
  );
}
