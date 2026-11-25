import "server-only";

import { cache } from "react";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./schema";

/** Drizzle-Client für die D1-Datenbank der aktuellen Anfrage. */
export const getDb = cache(() => drizzle(getCloudflareContext().env.DB, { schema }));

export type Database = ReturnType<typeof getDb>;
export { schema };
