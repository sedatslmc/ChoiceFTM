"use client";

import { useActionState, useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import type { CategoryOption } from "@/lib/categories";
import { addCategoryAction, deleteCategoryAction, moveCategoryAction, saveCategoryAction } from "@/server/category-actions";
import { FormMessage } from "@/components/app/form-message";
import { IconPicker } from "@/components/app/icon-picker";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

export function AddCategoryForm() {
  const [state, action] = useActionState(addCategoryAction, {});
  return (
    <form action={action} className="space-y-3" key={state.ok ? state.message : "form"}>
      <FormMessage state={state} />
      <Field label="Name" htmlFor="new-label" error={state.errors?.label}>
        <Input id="new-label" name="label" defaultValue={state.ok ? "" : state.values?.label} placeholder="z. B. Wirtschaft & Recht" required />
      </Field>
      <Field label="Icon und Farbe" htmlFor="new-icon">
        <IconPicker id="new-icon" defaultIcon="sparkles" colorName="color" defaultColor="blue" />
      </Field>
      <Checkbox name="highlight" label="Hervorheben" hint="Blaues Etikett in der Modulliste, wie bei Nachhilfe." />
      <SubmitButton pendingText="Anlegen …">Kategorie anlegen</SubmitButton>
    </form>
  );
}

/** Eine Kategorie: Name und Hervorhebung direkt ändern, verschieben, löschen (mit Ersatz für ihre Module). */
export function CategoryRow({
  category,
  modules,
  first,
  last,
  others,
}: {
  category: CategoryOption;
  modules: number;
  first: boolean;
  last: boolean;
  others: CategoryOption[];
}) {
  const [state, save] = useActionState(saveCategoryAction, {});
  const [delState, remove] = useActionState(deleteCategoryAction, {});
  const [deleting, setDeleting] = useState(false);
  const [moving, startMove] = useTransition();
  const move = (dir: -1 | 1) => startMove(() => moveCategoryAction(category.key, dir));

  return (
    <li className="px-5 py-4 sm:px-6">
      <form action={save} className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <input type="hidden" name="key" value={category.key} />
        <div className="flex-1 space-y-1">
          <Input name="label" aria-label="Name" defaultValue={state.values?.label ?? category.label} required />
          {state.errors?.label && <p className="text-xs text-danger">{state.errors.label}</p>}
          <IconPicker defaultIcon={category.icon} colorName="color" defaultColor={category.color} />
          <p className="text-xs text-muted-foreground">
            {modules === 0 ? "Noch kein Modul" : modules === 1 ? "1 Modul" : `${modules} Module`}
          </p>
        </div>
        <label className="flex h-10 items-center gap-2 text-sm">
          <input type="checkbox" name="highlight" defaultChecked={category.highlight} className="size-4 accent-[hsl(var(--primary))]" />
          Hervorheben
        </label>
        <div className="flex items-center gap-1">
          <SubmitButton size="sm" variant="secondary" pendingText="…">
            Speichern
          </SubmitButton>
          <Button type="button" size="icon" variant="ghost" aria-label="Nach oben" disabled={first || moving} onClick={() => move(-1)}>
            <ArrowUp />
          </Button>
          <Button type="button" size="icon" variant="ghost" aria-label="Nach unten" disabled={last || moving} onClick={() => move(1)}>
            <ArrowDown />
          </Button>
          <Button type="button" size="icon" variant="ghost" aria-label="Löschen" disabled={others.length === 0} onClick={() => setDeleting((d) => !d)}>
            <Trash2 className="text-danger" />
          </Button>
        </div>
      </form>
      {state.ok && state.message && <p className="mt-1 text-xs text-success">{state.message}</p>}
      {deleting && (
        <form action={remove} className="mt-3 space-y-2 rounded-2xl bg-danger/[0.06] p-3">
          <FormMessage state={delState} />
          <input type="hidden" name="key" value={category.key} />
          {modules > 0 ? (
            <Field label={`${modules === 1 ? "Das Modul wechselt" : `Die ${modules} Module wechseln`} in`} htmlFor={`target-${category.key}`} error={delState.errors?.target}>
              <Select id={`target-${category.key}`} name="target" defaultValue="">
                <option value="">Kategorie wählen …</option>
                {others.map((o) => (
                  <option key={o.key} value={o.key}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </Field>
          ) : (
            <p className="text-sm">„{category.label}“ wird von keinem Modul verwendet.</p>
          )}
          <div className="flex gap-2">
            <SubmitButton size="sm" variant="destructive" pendingText="Löschen …">
              Endgültig löschen
            </SubmitButton>
            <Button type="button" size="sm" variant="ghost" onClick={() => setDeleting(false)}>
              Abbrechen
            </Button>
          </div>
        </form>
      )}
    </li>
  );
}
