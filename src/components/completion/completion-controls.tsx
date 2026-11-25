"use client";

import { useState, useTransition } from "react";
import { Wand2 } from "lucide-react";
import type { CompletionStatus } from "@/lib/completion-rules";
import { COMPLETION_SHORT } from "@/lib/completion-ui";
import { applySuggestionsAction, setCompletionAction } from "@/server/completion-actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";

const STATUSES: CompletionStatus[] = ["OPEN", "PASSED", "FAILED"];

export function CompletionSelect({ moduleId, studentId, status, name }: { moduleId: string; studentId: string; status: CompletionStatus; name: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <Select
        aria-label={`Abschluss ${name}`}
        className="h-9 w-full text-sm sm:w-44"
        value={status}
        disabled={pending}
        onChange={(ev) =>
          start(async () => {
            const r = await setCompletionAction(moduleId, studentId, ev.target.value);
            setError(r.ok ? null : (r.message ?? null));
          })
        }
      >
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {COMPLETION_SHORT[s]}
          </option>
        ))}
      </Select>
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}

export function ApplySuggestions({ moduleId, count }: { moduleId: string; count: number }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok?: boolean; message?: string } | null>(null);
  return (
    <div className="space-y-2">
      <Button variant="secondary" disabled={pending || count === 0} onClick={() => start(async () => setResult(await applySuggestionsAction(moduleId)))}>
        <Wand2 /> {count > 0 ? `${count} Vorschläge übernehmen` : "Keine offenen Vorschläge"}
      </Button>
      {result?.message && <Alert tone={result.ok ? "success" : "error"}>{result.message}</Alert>}
    </div>
  );
}
