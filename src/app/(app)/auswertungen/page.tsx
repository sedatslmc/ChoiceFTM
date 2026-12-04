import { redirect } from "next/navigation";

/** Früherer Bereich, jetzt Teil der Übersicht. */
export default function Page() {
  redirect("/dashboard");
}
