"use client";

import { useActionState } from "react";
import type { CertificateSettings } from "@/lib/services/settings";
import type { ActionState } from "@/lib/validation/common";
import { saveCertificateSettingsAction } from "@/server/completion-actions";
import { Alert } from "@/components/ui/alert";
import { Checkbox, Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

export function CertificateSettingsForm({ settings }: { settings: CertificateSettings }) {
  const [state, action] = useActionState(saveCertificateSettingsAction, {} as ActionState);
  const e = state.errors ?? {};
  const v = (k: keyof CertificateSettings) => (state.values?.[k] ?? String(settings[k])) as string;
  return (
    <form action={action} className="space-y-4">
      {state.message && <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name der Schule" htmlFor="cert-school" error={e.schoolName} hint="Erscheint oben auf dem Zertifikat.">
          <Input id="cert-school" name="schoolName" defaultValue={v("schoolName")} placeholder="z. B. Gymnasium Musterstadt" />
        </Field>
        <Field label="Ort" htmlFor="cert-place" error={e.place} hint="Für „Ort, Datum“.">
          <Input id="cert-place" name="place" defaultValue={v("place")} placeholder="z. B. Musterstadt" />
        </Field>
        <Field label="Unterschrift" htmlFor="cert-signer" error={e.signerTitle} hint="Beschriftung unter der Unterschriftslinie.">
          <Input id="cert-signer" name="signerTitle" defaultValue={v("signerTitle")} />
        </Field>
      </div>
      <Checkbox name="showHours" label="Besuchte Stunden auf dem Zertifikat angeben" defaultChecked={settings.showHours} />
      <SubmitButton>Speichern</SubmitButton>
    </form>
  );
}
