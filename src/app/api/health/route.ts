import { sql } from "drizzle-orm";
import { getDb } from "@/db";

export const dynamic = "force-dynamic";

/** Statusprüfung für Monitoring/Deployment. */
export async function GET() {
  try {
    await (await getDb()).run(sql`SELECT 1`);
    return Response.json({ status: "ok", commit: process.env.BUILD_COMMIT });
  } catch {
    return Response.json({ status: "error" }, { status: 503 });
  }
}
