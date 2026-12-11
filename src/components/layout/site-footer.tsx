import Link from "next/link";
import { CREATORS } from "@/lib/creators";
import { cn } from "@/lib/utils";

/** Fußzeile mit Credits und Pflichtlinks (Datenschutz, Impressum). */
export function SiteFooter({ className, names = true }: { className?: string; names?: boolean }) {
  return (
    <footer className={cn("flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4 text-xs text-muted-foreground", className)}>
      <p>
        © {new Date().getFullYear()} ChoiceFTM
        {names && (
          <>
            {" · "}
            <Link href="/ueber" className="font-medium hover:text-foreground">
              {CREATORS.map((c) => c.name).join(", ")}
            </Link>
          </>
        )}
      </p>
      <nav aria-label="Rechtliches" className="flex gap-4">
        <Link href="/ueber" className="hover:text-foreground">
          Über
        </Link>
        <Link href="/datenschutz" className="hover:text-foreground">
          Datenschutz
        </Link>
        <Link href="/impressum" className="hover:text-foreground">
          Impressum
        </Link>
      </nav>
    </footer>
  );
}
