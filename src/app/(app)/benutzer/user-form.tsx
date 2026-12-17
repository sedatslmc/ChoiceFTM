"use client";

import { useActionState, useState } from "react";
import type { Role, User } from "@/db/schema";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { importStudentsAction, saveUserAction, teacherFirstNamesAction } from "@/server/admin-actions";
import { FormMessage } from "@/components/app/form-message";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

type EditableUser = Pick<User, "id" | "firstName" | "lastName" | "shortCode" | "email" | "role" | "className" | "active">;

export function UserForm({ user, classes }: { user?: EditableUser; classes: string[] }) {
  const [state, action] = useActionState(saveUserAction, {});
  const e = state.errors ?? {};
  const v = state.values ?? {};
  const [role, setRole] = useState<Role>((v.role as Role) ?? user?.role ?? "STUDENT");
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage state={state} />
      {user && <input type="hidden" name="id" value={user.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={role === "STUDENT" ? "Vorname" : "Vorname (optional)"}
          htmlFor="firstName"
          error={e.firstName}
          hint={role === "STUDENT" ? undefined : "Leer lassen, wenn unbekannt: Dann steht überall „Prof. Nachname“."}
        >
          <Input id="firstName" name="firstName" defaultValue={v.firstName ?? user?.firstName} required={role === "STUDENT"} />
        </Field>
        <Field label="Nachname" htmlFor="lastName" error={e.lastName}>
          <Input id="lastName" name="lastName" defaultValue={v.lastName ?? user?.lastName} required />
        </Field>
        <Field label="E-Mail-Adresse" htmlFor="email" error={e.email}>
          <Input id="email" name="email" type="email" defaultValue={v.email ?? user?.email} required />
        </Field>
        <Field label="Rolle" htmlFor="role" error={e.role}>
          <Select id="role" name="role" value={role} onChange={(ev) => setRole(ev.target.value as Role)}>
            {(Object.keys(ROLE_LABELS) as Role[]).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </Select>
        </Field>
        {role !== "STUDENT" && (
          <Field label="Kürzel (optional)" htmlFor="shortCode" error={e.shortCode} hint="Lehrerkürzel der Schule, z. B. ANW.">
            <Input id="shortCode" name="shortCode" defaultValue={v.shortCode ?? user?.shortCode ?? ""} className="uppercase" maxLength={8} />
          </Field>
        )}
        {role === "STUDENT" && (
          <Field label="Klasse" htmlFor="className" error={e.className} hint={classes.length ? undefined : "Klassen werden beim Schuljahr hinterlegt."}>
            <Select id="className" name="className" defaultValue={v.className ?? user?.className ?? ""}>
              <option value="">–</option>
              {[...new Set([...(user?.className ? [user.className] : []), ...classes])].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field
          label={user ? "Neues Passwort (optional)" : "Startpasswort"}
          htmlFor="password"
          error={e.password}
          hint={user ? "Nur ausfüllen, um das Passwort zurückzusetzen." : "Mindestens 10 Zeichen, mit Buchstaben und Ziffern. Bitte sicher weitergeben."}
        >
          <Input id="password" name="password" type="password" autoComplete="new-password" required={!user} />
        </Field>
      </div>
      {user && <Checkbox name="active" label="Konto aktiv" hint="Deaktivierte Konten können sich nicht anmelden; ihre Daten bleiben erhalten." defaultChecked={user.active} />}
      <SubmitButton pendingText="Speichern …">{user ? "Speichern" : "Benutzer anlegen"}</SubmitButton>
    </form>
  );
}

export function ImportForm() {
  const [state, action] = useActionState(importStudentsAction, {});
  const e = state.errors ?? {};
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage state={state} />
      <Field label="Schüler (eine Zeile pro Person)" htmlFor="rows" error={e.rows} hint="Vorname;Nachname;E-Mail;Klasse – z. B. direkt aus Excel kopiert.">
        <Textarea
          id="rows"
          name="rows"
          rows={8}
          className="font-mono text-xs"
          defaultValue={state.ok ? "" : state.values?.rows}
          placeholder={"Lena;Huber;lena.huber@schule.org;3a\nJonas;Gruber;jonas.gruber@schule.org;3b"}
        />
      </Field>
      <Field label="Startpasswort für alle" htmlFor="import-password" error={e.password}>
        <Input id="import-password" name="password" type="password" autoComplete="new-password" />
      </Field>
      <SubmitButton variant="secondary" pendingText="Wird angelegt …">
        Schüler anlegen
      </SubmitButton>
    </form>
  );
}

/** Vornamen von Lehrpersonen nachtragen: eine Zeile pro Person, leere Felder bleiben unverändert. */
export function FirstNamesForm({ teachers }: { teachers: { id: string; lastName: string; shortCode: string }[] }) {
  const [state, action] = useActionState(teacherFirstNamesAction, {});
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage state={state} />
      <div className="max-h-[60vh] divide-y overflow-y-auto rounded-xl border">
        {teachers.map((t) => (
          <label key={t.id} className="grid grid-cols-[1fr_auto] items-center gap-3 px-4 py-2 sm:grid-cols-[14rem_1fr]">
            <span className="text-sm">
              <span className="font-medium">{t.lastName}</span> <span className="text-muted-foreground">({t.shortCode})</span>
            </span>
            <Input name={`fn_${t.id}`} placeholder="Vorname" autoComplete="off" defaultValue={state.ok ? "" : state.values?.[`fn_${t.id}`]} className="h-9" />
          </label>
        ))}
      </div>
      <SubmitButton pendingText="Wird gespeichert …">Vornamen speichern</SubmitButton>
    </form>
  );
}
