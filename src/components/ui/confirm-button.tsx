"use client";

import { useEffect, useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { Button, type ButtonProps } from "./button";

/**
 * Zweistufiger Button für unumkehrbare Aktionen: erster Klick fragt nach,
 * zweiter Klick führt aus. Nach 4 Sekunden ohne Bestätigung zurückgesetzt.
 */
export function ConfirmButton({
  onConfirm,
  confirmLabel = "Wirklich?",
  children,
  ...props
}: Omit<ButtonProps, "onClick"> & { onConfirm: () => Promise<unknown>; confirmLabel?: string }) {
  const [armed, setArmed] = useState(false);
  const [pending, start] = useTransition();
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);

  return (
    <Button
      type="button"
      {...props}
      variant={armed ? "destructive" : props.variant}
      disabled={pending || props.disabled}
      onClick={() => (armed ? start(async () => { await onConfirm(); setArmed(false); }) : setArmed(true))}
    >
      {pending && <Loader2 className="animate-spin" />}
      {armed ? confirmLabel : children}
    </Button>
  );
}
