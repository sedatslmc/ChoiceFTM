import type { Metadata } from "next";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { getCategories } from "@/lib/data";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { AddCategoryForm, CategoryRow } from "./forms";

export const metadata: Metadata = { title: "Kategorien" };

/** Administration: Modulkategorien anlegen, umbenennen, sortieren und löschen. */
export default async function CategoriesPage() {
  await requireUser("ADMIN");
  const [categories, counts] = await Promise.all([
    getCategories(),
    (await getDb()).all<{ category: string; n: number }>(sql`SELECT category, count(*) AS n FROM modules GROUP BY category`),
  ]);
  const used = new Map(counts.map((c) => [c.category, c.n]));
  return (
    <>
      <PageHeader title="Kategorien" description="Nach diesen Kategorien filtern Schüler in der Modulwahl. Die Reihenfolge hier gilt überall." />
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <Card className="h-fit">
          <ul className="divide-y">
            {categories.map((c, i) => (
              <CategoryRow
                key={c.key}
                category={c}
                modules={used.get(c.key) ?? 0}
                first={i === 0}
                last={i === categories.length - 1}
                others={categories.filter((o) => o.key !== c.key)}
              />
            ))}
          </ul>
        </Card>
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Neue Kategorie</CardTitle>
            <CardDescription>Erscheint sofort in der Modulwahl und beim Anlegen von Modulen.</CardDescription>
          </CardHeader>
          <CardContent>
            <AddCategoryForm />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
