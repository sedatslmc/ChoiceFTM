"use server";

import { revalidatePath } from "next/cache";
import { and, eq, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { assertUser } from "@/lib/auth/session";
import { PLACE_LABELS, ROOM_PLACES, roomNameError, type RoomPlace } from "@/lib/locations";
import { formValues, type ActionState } from "@/lib/validation/common";

/**
 * Räume (nur Administration): hinzufügen, umbenennen, entfernen. Module speichern ihren Ort als Text,
 * bestehende Module behalten also den alten Raumnamen, bis sie bearbeitet werden.
 */
async function taken(place: RoomPlace, name: string, except?: string) {
  const rows = await (await getDb())
    .select({ id: schema.rooms.id, name: schema.rooms.name })
    .from(schema.rooms)
    .where(except ? and(eq(schema.rooms.place, place), ne(schema.rooms.id, except)) : eq(schema.rooms.place, place));
  return rows.some((r) => r.name.toLocaleLowerCase("de") === name.toLocaleLowerCase("de"));
}

function placeOf(formData: FormData): RoomPlace | null {
  const place = String(formData.get("place") ?? "");
  return (ROOM_PLACES as readonly string[]).includes(place) ? (place as RoomPlace) : null;
}

export async function addRoomsAction(_: ActionState, formData: FormData): Promise<ActionState> {
  await assertUser("ADMIN");
  const place = placeOf(formData);
  if (!place) return { errors: { place: "Bitte HTL Dornbirn oder WIFI wählen." }, values: formValues(formData) };
  // Mehrere Räume auf einmal: durch Komma, Leerzeichen oder Zeilen getrennt
  const names = [...new Set(String(formData.get("names") ?? "").split(/[\s,;]+/).map((n) => n.trim()).filter(Boolean))];
  if (!names.length) return { errors: { names: "Bitte mindestens einen Raum angeben." }, values: formValues(formData) };
  const bad = names.map(roomNameError).find(Boolean);
  if (bad) return { errors: { names: bad }, values: formValues(formData) };
  const fresh: string[] = [];
  for (const name of names) if (!(await taken(place, name))) fresh.push(name);
  if (!fresh.length) return { errors: { names: names.length === 1 ? "Diesen Raum gibt es schon." : "Diese Räume gibt es schon." }, values: formValues(formData) };
  await (await getDb()).insert(schema.rooms).values(fresh.map((name) => ({ place, name })));
  revalidatePath("/", "layout");
  const skipped = names.length - fresh.length;
  return {
    ok: true,
    message: `${fresh.length === 1 ? `Raum „${fresh[0]}“` : `${fresh.length} Räume`} bei ${PLACE_LABELS[place]} hinzugefügt.${skipped ? ` ${skipped} gab es schon.` : ""}`,
  };
}

export async function renameRoomAction(_: ActionState, formData: FormData): Promise<ActionState> {
  await assertUser("ADMIN");
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const db = await getDb();
  const room = await db.query.rooms.findFirst({ where: eq(schema.rooms.id, id) });
  if (!room) return { message: "Diesen Raum gibt es nicht mehr." };
  const bad = roomNameError(name);
  if (bad) return { errors: { name: bad }, values: formValues(formData) };
  if (await taken(room.place, name, room.id)) return { errors: { name: "Diesen Raum gibt es schon." }, values: formValues(formData) };
  await db.update(schema.rooms).set({ name }).where(eq(schema.rooms.id, room.id));
  revalidatePath("/", "layout");
  return { ok: true, message: `Umbenannt in „${name}“.` };
}

export async function deleteRoomAction(id: string): Promise<void> {
  await assertUser("ADMIN");
  await (await getDb()).delete(schema.rooms).where(eq(schema.rooms.id, id));
  revalidatePath("/", "layout");
}
