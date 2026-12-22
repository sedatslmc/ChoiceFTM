"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ModuleIconTile } from "@/components/app/icon-tile";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EnrollButton } from "./enroll-button";
import { UndoEnrollButton } from "./undo-enroll-button";

/** Eine Zeile der Modulliste, auf dem Server fertig aufbereitet (nur, was angezeigt wird). */
export type ModuleTableRow = {
  id: string;
  number: number;
  title: string;
  icon: string | null;
  categoryIcon: string | null;
  color: string | null;
  enrolledMine: boolean;
  category: string;
  highlight: boolean;
  kind: string;
  social: boolean;
  grades: string | null;
  info: string;
  dates: string;
  hours: string;
  sessionCount: number;
  enrolled: number;
  min: number;
  max: number;
  /** Nur für Schüler: Anmelden-Knopf oder Grund, warum es nicht geht. */
  action?: { closed?: string; clash?: string; limited?: boolean; undo?: { until: number; windowEnd: number | null } | null };
};

export type ModuleTableGroup = { sem: 1 | 2; current: boolean; rows: ModuleTableRow[] };

/**
 * Modulliste. Wird erst im Browser gezeichnet: Mit 200 Modulen wäre die fertige Tabelle über
 * 1 MB HTML, und das Rendern auf dem Server überschreitet die Rechenzeit, die Cloudflare
 * Workers im Gratis-Tarif pro Anfrage erlauben. Gefiltert wird mit ModuleFilters (data-mid).
 */
export function ModuleTable({ groups, isStudent }: { groups: ModuleTableGroup[]; isStudent: boolean }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!ready)
    return (
      <Card>
        <p className="px-6 py-8 text-sm text-muted-foreground">Module werden geladen …</p>
      </Card>
    );
  return (
    <div className="space-y-6">
      {groups.map(({ sem, current, rows }) => (
        <Card key={sem} data-sem={sem}>
          <div className="flex items-center gap-2 px-5 pt-5 pb-3 sm:px-6">
            <h2 className="text-base font-semibold">{sem}. Semester</h2>
            {current && <Badge tone="primary">aktuell</Badge>}
          </div>
          <Table>
            <THead>
              <TR>
                <TH className="w-12">Nr.</TH>
                <TH>Modul</TH>
                <TH className="hidden md:table-cell">Zeitraum</TH>
                <TH className="hidden sm:table-cell">Umfang</TH>
                <TH>Plätze</TH>
                {isStudent && <TH className="hidden sm:table-cell" />}
              </TR>
            </THead>
            <TBody>
              {rows.map((m) => (
                <TR key={m.id} data-mid={m.id}>
                  <TD className="tabular text-muted-foreground">{m.number}</TD>
                  <TD>
                    <div className="flex items-start gap-3">
                      <ModuleIconTile m={m} size="md" className="mt-0.5" />
                      <div className="min-w-0">
                        <Link href={`/module/${m.id}`} className="font-medium hover:text-primary">
                          {m.title}
                        </Link>
                        {m.enrolledMine && (
                          <Badge tone="success" className="ml-2">
                            angemeldet
                          </Badge>
                        )}
                        <Badge tone={m.highlight ? "primary" : "neutral"} className="ml-2 align-middle">
                          {m.category}
                        </Badge>
                        <Badge tone={m.social ? "success" : "outline"} className="ml-2 align-middle">
                          {m.kind}
                        </Badge>
                        {m.grades && (
                          <Badge tone="outline" className="ml-2 align-middle">
                            nur {m.grades}
                          </Badge>
                        )}
                        <p className="text-xs text-muted-foreground">{m.info}</p>
                        {m.action && (
                          <div className="mt-2 sm:hidden">
                            <StudentAction m={m} />
                          </div>
                        )}
                      </div>
                    </div>
                  </TD>
                  <TD className="hidden whitespace-nowrap text-muted-foreground md:table-cell">{m.dates}</TD>
                  <TD className="hidden whitespace-nowrap sm:table-cell">
                    {m.hours} <span className="text-xs text-muted-foreground">· {m.sessionCount} Termine</span>
                  </TD>
                  <TD className="whitespace-nowrap">
                    <Seats m={m} />
                  </TD>
                  {isStudent && <TD className="hidden sm:table-cell">{m.action && <StudentAction m={m} />}</TD>}
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      ))}
    </div>
  );
}

function Seats({ m }: { m: ModuleTableRow }) {
  return (
    <span className="tabular">
      {m.enrolled} / {m.max}
      {m.enrolled >= m.max ? (
        <Badge tone="danger" className="ml-2">
          voll
        </Badge>
      ) : m.enrolled < m.min ? (
        <Badge tone="warning" className="ml-2" title={`Das Modul braucht mindestens ${m.min} angemeldete Schüler`}>
          mind. {m.min} Schüler
        </Badge>
      ) : null}
    </span>
  );
}

/** Anmelden-Knopf bzw. Grund, warum eine Anmeldung gerade nicht geht. */
function StudentAction({ m }: { m: ModuleTableRow }) {
  const a = m.action!;
  if (m.enrolledMine) return a.undo ? <UndoEnrollButton moduleId={m.id} until={a.undo.until} windowEnd={a.undo.windowEnd} /> : null;
  if (a.closed) return <Badge tone="outline">{a.closed}</Badge>;
  if (a.clash)
    return (
      <span className="flex flex-col items-start gap-1">
        <Badge tone="warning">Zeitüberschneidung</Badge>
        <span className="text-xs text-muted-foreground">mit „{a.clash}“</span>
      </span>
    );
  if (a.limited)
    return (
      <span className="flex flex-col items-start gap-1">
        <Badge tone="warning">Limit erreicht</Badge>
        <span className="text-xs text-muted-foreground">zu viele Module gleichzeitig</span>
      </span>
    );
  return <EnrollButton moduleId={m.id} disabled={m.enrolled >= m.max} />;
}
