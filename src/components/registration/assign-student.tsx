"use client";

import { useState, useTransition } from "react";
import { UserPlus } from "lucide-react";
import type { ActionState } from "@/lib/validation/common";
import { assignStudentAction } from "@/server/enrollment-actions";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type AssignOption = { id: string; label: string };

/** Auswahl + Button: einen Schüler einem Modul zuordnen (Administration). */
export function AssignStudent({ studentId, options, compact }: { studentId: string; options: AssignOption[]; compact?: boolean }) {
  const [moduleId, setModuleId] = useState("");
  const [result, setResult] = useState<ActionState | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className={cn("flex flex-col gap-1", compact ? "min-w-56" : "")}>
      <div className="flex gap-2">
        <Select value={moduleId} onChange={(ev) => setModuleId(ev.target.value)} aria-label="Modul wählen" className="h-9 min-w-0 flex-1 text-xs">
          <option value="">Modul wählen …</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </Select>
        <Button
          size="sm"
          disabled={!moduleId || pending}
          onClick={() =>
            start(async () => {
              setResult(await assignStudentAction(moduleId, studentId));
              setModuleId("");
            })
          }
          aria-label="Zuordnen"
        >
          <UserPlus />
          <span className="max-sm:hidden">Zuordnen</span>
        </Button>
      </div>
      {result?.message && <p className={cn("text-xs", result.ok ? "text-success" : "text-danger")}>{result.message}</p>}
    </div>
  );
}
