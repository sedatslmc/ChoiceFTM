"use client";

import { useState } from "react";

/**
 * Aufklappbereich (`<details>`), der beim ersten Anzeigen offen sein kann, danach aber
 * nur noch vom Nutzer auf- und zugeklappt wird. Ein Neuladen der Daten (z. B. nach dem
 * Eintragen eines Schülers) klappt ihn also nicht plötzlich wieder zu.
 */
export function Disclosure({ defaultOpen = false, ...props }: React.DetailsHTMLAttributes<HTMLDetailsElement> & { defaultOpen?: boolean }) {
  const [initial] = useState(defaultOpen);
  return <details {...props} open={initial || undefined} />;
}
