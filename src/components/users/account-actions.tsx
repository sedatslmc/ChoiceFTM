"use client";

import { useState, useTransition } from "react";
import { Copy, KeyRound, Power, PowerOff } from "lucide-react";
import type { UserStatus } from "@prisma/client";
import type { ActionState } from "@/lib/validation/common";
import { sendPasswordLinkAction, setUserStatusAction } from "@/server/user-actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function AccountActions({ userId, status, isSelf }: { userId: string; status: UserStatus; isSelf: boolean }) {
  const [result, setResult] = useState<ActionState | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, startTransition] = useTransition();

  const run = (fn: () => Promise<ActionState>) =>
    startTransition(async () => {
      setCopied(false);
      setResult(await fn());
    });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Konto</CardTitle>
        <CardDescription>Zugang verwalten</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {result?.message && (
          <Alert tone={result.ok ? "success" : "error"}>
            {result.message}
            {result.link && (
              <div className="mt-2 flex items-center gap-2">
                <code className="block min-w-0 flex-1 truncate rounded bg-surface px-2 py-1 text-xs text-foreground">{result.link}</code>
                <Button
                  size="sm"
                  variant="secondary"
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(result.link!);
                    setCopied(true);
                  }}
                >
                  <Copy /> {copied ? "Kopiert" : "Kopieren"}
                </Button>
              </div>
            )}
          </Alert>
        )}
        <Button
          variant="secondary"
          className="w-full justify-start"
          disabled={pending || status === "INACTIVE"}
          onClick={() => run(() => sendPasswordLinkAction(userId))}
        >
          <KeyRound /> {status === "INVITED" ? "Einladung erneut senden" : "Link zum Zurücksetzen senden"}
        </Button>
        {!isSelf &&
          (status === "INACTIVE" ? (
            <Button variant="secondary" className="w-full justify-start" disabled={pending} onClick={() => run(() => setUserStatusAction(userId, true))}>
              <Power /> Konto aktivieren
            </Button>
          ) : (
            <Button
              variant="secondary"
              className="w-full justify-start text-danger hover:text-danger"
              disabled={pending}
              onClick={() => run(() => setUserStatusAction(userId, false))}
            >
              <PowerOff /> Konto deaktivieren
            </Button>
          ))}
      </CardContent>
    </Card>
  );
}
