"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { CATEGORY_BADGE, CATEGORY_COLOR_LABELS } from "@/lib/category-colors";
import { CATEGORY_COLORS } from "@/lib/validation/catalog";
import type { ActionState } from "@/lib/validation/common";
import { createCategoryAction, deleteCategoryAction } from "@/server/catalog-actions";
import { Alert } from "@/components/ui/alert";
import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { cn } from "@/lib/utils";

export function CategoryManager({ categories }: { categories: { id: string; name: string; color: string; modules: number }[] }) {
  const [state, formAction] = useActionState(createCategoryAction, {});
  const [result, setResult] = useState<ActionState | null>(null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);

  return (
    <div className="space-y-5">
      {result?.message && <Alert tone={result.ok ? "success" : "error"}>{result.message}</Alert>}
      <ul className="flex flex-wrap gap-2">
        {categories.map((c) => (
          <li key={c.id} className={cn("flex items-center gap-1 rounded-full py-0.5 pl-3 pr-1 text-sm font-medium", CATEGORY_BADGE[c.color])}>
            {c.name}
            <span className="text-xs opacity-70">({c.modules})</span>
            <ConfirmButton
              variant="ghost"
              size="sm"
              className="h-6 rounded-full px-1.5 text-current"
              aria-label={`${c.name} löschen`}
              confirmLabel="Löschen?"
              onConfirm={async () => setResult(await deleteCategoryAction(c.id))}
            >
              <X className="size-3.5" />
            </ConfirmButton>
          </li>
        ))}
      </ul>
      <form ref={ref} action={formAction} className="flex flex-col gap-3 sm:flex-row sm:items-end" noValidate>
        <Field label="Neue Kategorie" htmlFor="cat-name" error={state.errors?.name} className="flex-1">
          <Input id="cat-name" name="name" placeholder="z. B. Musik" />
        </Field>
        <Field label="Farbe" htmlFor="cat-color" className="sm:w-40">
          <Select id="cat-color" name="color" defaultValue="sky">
            {CATEGORY_COLORS.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_COLOR_LABELS[c]}
              </option>
            ))}
          </Select>
        </Field>
        <SubmitButton variant="secondary">Hinzufügen</SubmitButton>
      </form>
      {state.message && <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>}
    </div>
  );
}
