"use client";

import { useActionState, useEffect, useRef } from "react";
import type { ActionState } from "@/lib/validation/common";
import { Alert } from "@/components/ui/alert";
import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

export type ProviderValues = {
  name: string;
  type: "INTERNAL" | "EXTERNAL";
  contactName: string | null;
  contactEmail: string | null;
  phone: string | null;
  website: string | null;
};

export function ProviderForm({
  action,
  defaults,
  submitLabel,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  defaults?: ProviderValues;
  submitLabel: string;
}) {
  const [state, formAction] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok && !defaults) ref.current?.reset();
  }, [state, defaults]);
  const e = state.errors ?? {};
  const v = (k: keyof ProviderValues) => state.values?.[k] ?? defaults?.[k] ?? "";
  const id = (k: string) => `${defaults?.name ?? "neu"}-${k}`.replace(/\s+/g, "-");

  return (
    <form ref={ref} action={formAction} className="space-y-3" noValidate>
      {state.message && <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" htmlFor={id("name")} error={e.name}>
          <Input id={id("name")} name="name" defaultValue={v("name")} placeholder="z. B. Rotes Kreuz" />
        </Field>
        <Field label="Art" htmlFor={id("type")}>
          <Select id={id("type")} name="type" defaultValue={v("type") || "EXTERNAL"}>
            <option value="EXTERNAL">Externer Partner</option>
            <option value="INTERNAL">Schulintern</option>
          </Select>
        </Field>
        <Field label="Ansprechperson" htmlFor={id("contactName")} error={e.contactName}>
          <Input id={id("contactName")} name="contactName" defaultValue={v("contactName")} />
        </Field>
        <Field label="E-Mail" htmlFor={id("contactEmail")} error={e.contactEmail}>
          <Input id={id("contactEmail")} name="contactEmail" type="email" defaultValue={v("contactEmail")} />
        </Field>
        <Field label="Telefon" htmlFor={id("phone")} error={e.phone}>
          <Input id={id("phone")} name="phone" type="tel" defaultValue={v("phone")} />
        </Field>
        <Field label="Website" htmlFor={id("website")} error={e.website}>
          <Input id={id("website")} name="website" defaultValue={v("website")} placeholder="www.beispiel.org" />
        </Field>
      </div>
      <div className="flex justify-end">
        <SubmitButton size="sm" pendingText="Wird gespeichert …">
          {submitLabel}
        </SubmitButton>
      </div>
    </form>
  );
}
