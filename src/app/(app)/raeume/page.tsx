import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getRooms } from "@/lib/data";
import { PLACE_LABELS, ROOM_PLACES } from "@/lib/locations";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { AddRoomsForm, RoomChip } from "./forms";

export const metadata: Metadata = { title: "Räume" };

/** Administration: Räume für die Ortsauswahl beim Anlegen von Modulen. */
export default async function RoomsPage() {
  await requireUser("ADMIN");
  const rooms = await getRooms();
  return (
    <>
      <PageHeader
        title="Räume"
        description="Aus diesen Räumen wählen Lehrpersonen den Ort eines Moduls. Klicke auf einen Raum, um ihn umzubenennen oder zu entfernen."
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          {ROOM_PLACES.map((place) => {
            const list = rooms.filter((r) => r.place === place);
            return (
              <Card key={place}>
                <CardHeader>
                  <CardTitle>{PLACE_LABELS[place]}</CardTitle>
                  <CardDescription>
                    {list.length === 1 ? "1 Raum" : `${list.length} Räume`}
                    {place === "WIFI" && " · Die Raumwahl ist hier freiwillig, „WIFI“ allein genügt."}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {list.length ? (
                    <ul className="flex flex-wrap gap-2">
                      {list.map((r) => (
                        <RoomChip key={r.id} room={r} />
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">Noch keine Räume.</p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Räume hinzufügen</CardTitle>
            <CardDescription>Mehrere auf einmal: durch Komma, Leerzeichen oder neue Zeile getrennt.</CardDescription>
          </CardHeader>
          <CardContent>
            <AddRoomsForm />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
