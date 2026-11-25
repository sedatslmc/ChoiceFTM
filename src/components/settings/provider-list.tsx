"use client";

import { useState } from "react";
import { Building2, ChevronDown, Trash2 } from "lucide-react";
import type { ActionState } from "@/lib/validation/common";
import { deleteProviderAction, saveProviderAction } from "@/server/catalog-actions";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { ProviderForm, type ProviderValues } from "./provider-form";

type Provider = ProviderValues & { id: string; modules: number; staff: number };

export function ProviderList({ providers }: { providers: Provider[] }) {
  const [result, setResult] = useState<ActionState | null>(null);
  return (
    <div className="space-y-3">
      {result?.message && <Alert tone={result.ok ? "success" : "error"}>{result.message}</Alert>}
      <ul className="divide-y rounded-lg border">
        {providers.map((p) => (
          <li key={p.id}>
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-muted/40 [&::-webkit-details-marker]:hidden">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                  <Building2 className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{p.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {p.modules} Module · {p.staff} Betreuer{p.contactEmail ? ` · ${p.contactEmail}` : ""}
                  </span>
                </span>
                <Badge tone={p.type === "INTERNAL" ? "primary" : "neutral"}>{p.type === "INTERNAL" ? "Schulintern" : "Extern"}</Badge>
                <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <div className="space-y-3 border-t bg-muted/20 px-4 py-4">
                <ProviderForm action={saveProviderAction.bind(null, p.id)} defaults={p} submitLabel="Speichern" />
                <div className="flex justify-start">
                  <ConfirmButton
                    variant="ghost"
                    size="sm"
                    className="text-danger"
                    confirmLabel="Wirklich löschen?"
                    onConfirm={async () => setResult(await deleteProviderAction(p.id))}
                  >
                    <Trash2 /> Anbieter löschen
                  </ConfirmButton>
                </div>
              </div>
            </details>
          </li>
        ))}
        {providers.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted-foreground">Noch keine Anbieter.</li>}
      </ul>
    </div>
  );
}
