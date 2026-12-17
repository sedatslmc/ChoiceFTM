"use client";

import { useActionState, useState, useTransition } from "react";
import { Pencil, Trash2, X } from "lucide-react";
import { PLACE_LABELS, ROOM_PLACES, type Room } from "@/lib/locations";
import { addRoomsAction, deleteRoomAction, renameRoomAction } from "@/server/room-actions";
import { FormMessage } from "@/components/app/form-message";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

export function AddRoomsForm() {
  const [state, action] = useActionState(addRoomsAction, {});
  const place = state.ok ? undefined : state.values?.place;
  return (
    <form action={action} className="space-y-3" key={state.ok ? state.message : "form"}>
      <FormMessage state={state} />
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Ort">
        {ROOM_PLACES.map((p) => (
          <label
            key={p}
            className="flex cursor-pointer items-center gap-2 rounded-full bg-foreground/[0.05] px-4 py-2 text-sm has-[:checked]:bg-primary/10 has-[:checked]:text-primary"
          >
            <input type="radio" name="place" value={p} defaultChecked={(place ?? "HTL") === p} className="size-4 accent-[hsl(var(--primary))]" />
            {PLACE_LABELS[p]}
          </label>
        ))}
      </div>
      <Field label="Raum oder Räume" htmlFor="room-names" error={state.errors?.names}>
        <Textarea id="room-names" name="names" rows={3} defaultValue={state.ok ? "" : state.values?.names} placeholder="z. B. 262, 263, Turnsaal" />
      </Field>
      <SubmitButton pendingText="Hinzufügen …">Hinzufügen</SubmitButton>
    </form>
  );
}

/** Ein Raum als Etikett; ein Klick öffnet Umbenennen und Entfernen. */
export function RoomChip({ room }: { room: Room }) {
  const [open, setOpen] = useState(false);
  const [state, rename] = useActionState(renameRoomAction, {});
  const [removing, startRemove] = useTransition();
  const [confirming, setConfirming] = useState(false);

  if (!open)
    return (
      <li>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="group inline-flex items-center gap-1.5 rounded-full bg-foreground/[0.05] px-3 py-1.5 text-sm hover:bg-primary/10 hover:text-primary"
          aria-label={`${room.name} bearbeiten`}
        >
          {room.name}
          <Pencil className="size-3 opacity-0 transition-opacity group-hover:opacity-60" />
        </button>
      </li>
    );

  return (
    <li className="w-full rounded-2xl bg-foreground/[0.04] p-3 sm:w-auto">
      <form action={rename} className="flex flex-wrap items-start gap-2">
        <input type="hidden" name="id" value={room.id} />
        <div className="space-y-1">
          <Input name="name" aria-label="Raumname" defaultValue={state.values?.name ?? room.name} className="h-9 w-40" autoFocus required />
          {state.errors?.name && <p className="text-xs text-danger">{state.errors.name}</p>}
          {state.message && !state.ok && <p className="text-xs text-danger">{state.message}</p>}
          {state.ok && <p className="text-xs text-success">{state.message}</p>}
        </div>
        <SubmitButton size="sm" variant="secondary" pendingText="…">
          Speichern
        </SubmitButton>
        {confirming ? (
          <Button type="button" size="sm" variant="destructive" disabled={removing} onClick={() => startRemove(() => deleteRoomAction(room.id))}>
            Wirklich entfernen
          </Button>
        ) : (
          <Button type="button" size="icon" variant="ghost" aria-label="Raum entfernen" onClick={() => setConfirming(true)}>
            <Trash2 className="text-danger" />
          </Button>
        )}
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label="Schließen"
          onClick={() => {
            setOpen(false);
            setConfirming(false);
          }}
        >
          <X />
        </Button>
      </form>
    </li>
  );
}
