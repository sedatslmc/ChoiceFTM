"use client";

import { useActionState, useState } from "react";
import type { Role, UserStatus } from "@prisma/client";
import type { ActionState } from "@/lib/validation/common";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { STATUS_LABELS } from "@/lib/users-ui";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

export type UserFormDefaults = {
  firstName?: string;
  lastName?: string;
  email?: string;
  role?: Role;
  status?: UserStatus;
  className?: string;
  isExternal?: boolean;
  providerId?: string | null;
  phone?: string | null;
};

type Props = {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  defaults?: UserFormDefaults;
  providers: { id: string; name: string }[];
  mode: "create" | "edit";
  hasPassword?: boolean;
  isSelf?: boolean;
};

export function UserForm({ action, defaults = {}, providers, mode, hasPassword, isSelf }: Props) {
  const [state, formAction] = useActionState(action, {});
  const [role, setRole] = useState<Role>(defaults.role ?? "STUDENT");
  const [isExternal, setIsExternal] = useState(defaults.isExternal ?? false);
  const e = state.errors ?? {};
  // Nach dem Absenden setzt React das Formular zurück – daher letzte Eingaben bevorzugen.
  const v = (key: keyof UserFormDefaults) => state.values?.[key] ?? (defaults[key] as string | undefined) ?? undefined;

  return (
    <form action={formAction} noValidate>
      <Card>
        <CardHeader>
          <CardTitle>Stammdaten</CardTitle>
          <CardDescription>Es werden nur die für den Betrieb notwendigen Daten gespeichert.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {state.message && <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Vorname" htmlFor="firstName" error={e.firstName}>
              <Input id="firstName" name="firstName" defaultValue={v("firstName")} autoComplete="off" required aria-invalid={!!e.firstName} />
            </Field>
            <Field label="Nachname" htmlFor="lastName" error={e.lastName}>
              <Input id="lastName" name="lastName" defaultValue={v("lastName")} autoComplete="off" required aria-invalid={!!e.lastName} />
            </Field>
          </div>
          <Field label="E-Mail-Adresse" htmlFor="email" error={e.email}>
            <Input id="email" name="email" type="email" defaultValue={v("email")} autoComplete="off" required aria-invalid={!!e.email} />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Rolle" htmlFor="role" error={e.role} hint={isSelf ? "Die eigene Rolle kann nicht geändert werden." : undefined}>
              <Select id="role" name="role" value={role} onChange={(ev) => setRole(ev.target.value as Role)} disabled={isSelf}>
                {(Object.keys(ROLE_LABELS) as Role[]).map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </Select>
              {isSelf && <input type="hidden" name="role" value={role} />}
            </Field>
            {mode === "edit" && (
              <Field label="Status" htmlFor="status" error={e.status}>
                <Select id="status" name="status" defaultValue={v("status")} disabled={isSelf}>
                  {(["ACTIVE", "INVITED", "INACTIVE"] as const).map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABELS[s]}
                    </option>
                  ))}
                </Select>
                {isSelf && <input type="hidden" name="status" value={defaults.status} />}
              </Field>
            )}
          </div>

          {role === "STUDENT" && (
            <Field label="Klasse" htmlFor="className" error={e.className} className="sm:max-w-[50%] sm:pr-2">
              <Input id="className" name="className" defaultValue={v("className")} placeholder="z. B. 4b" required aria-invalid={!!e.className} />
            </Field>
          )}

          {role === "TEACHER" && (
            <div className="space-y-4 rounded-lg border bg-muted/30 p-4">
              <label className="flex items-center gap-2.5 text-sm font-medium">
                <input
                  type="checkbox"
                  name="isExternal"
                  checked={isExternal}
                  onChange={(ev) => setIsExternal(ev.target.checked)}
                  className="size-4 rounded border-input accent-[hsl(var(--primary))]"
                />
                Externer Betreuer (z. B. Partnerorganisation)
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                {isExternal && (
                  <Field label="Anbieter / Organisation" htmlFor="providerId" hint={providers.length === 0 ? "Anbieter werden ab Phase 2 verwaltet." : undefined}>
                    <Select id="providerId" name="providerId" defaultValue={v("providerId") ?? ""}>
                      <option value="">– keiner –</option>
                      {providers.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                )}
                <Field label="Telefon (optional)" htmlFor="phone" error={e.phone}>
                  <Input id="phone" name="phone" type="tel" defaultValue={v("phone") ?? ""} />
                </Field>
              </div>
            </div>
          )}

          <Field
            label={mode === "create" ? "Startpasswort (optional)" : "Neues Passwort (optional)"}
            htmlFor="password"
            error={e.password}
            hint={
              mode === "create"
                ? "Leer lassen, um eine Einladung per E-Mail zu senden. Die Person legt ihr Passwort dann selbst fest."
                : hasPassword
                  ? "Nur ausfüllen, um das Passwort direkt zu ändern. Alle Sitzungen werden dabei beendet."
                  : "Für dieses Konto ist noch kein Passwort gesetzt."
            }
          >
            <Input id="password" name="password" type="password" autoComplete="new-password" aria-invalid={!!e.password} />
          </Field>
        </CardContent>
        <CardFooter>
          <SubmitButton pendingText="Wird gespeichert …">{mode === "create" ? "Benutzer anlegen" : "Änderungen speichern"}</SubmitButton>
        </CardFooter>
      </Card>
    </form>
  );
}
