"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";

type Result = void | { ok: boolean; message: string };

/**
 * Knopf, der eine (gebundene) Server Action ausführt. Mit `confirm` fragt er
 * vorher nach (zweiter Klick). Gibt die Action eine Meldung zurück, wird sie angezeigt.
 */
export function ActionButton({
  action,
  confirm,
  children,
  ...props
}: Omit<ButtonProps, "onClick" | "action"> & { action: () => Promise<Result>; confirm?: string }) {
  const [message, setMessage] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, start] = useTransition();
  const run = async () => {
    const r = await action();
    if (r) setMessage(r);
  };
  return (
    <span className="inline-flex flex-col items-start gap-1">
      {confirm ? (
        <ConfirmButton {...props} confirmLabel={confirm} onConfirm={run}>
          {children}
        </ConfirmButton>
      ) : (
        <Button type="button" {...props} disabled={pending || props.disabled} onClick={() => start(run)}>
          {pending && <Loader2 className="animate-spin" />}
          {children}
        </Button>
      )}
      {message && (
        <span role="status" className={message.ok ? "text-xs text-success" : "text-xs text-danger"}>
          {message.message}
        </span>
      )}
    </span>
  );
}
