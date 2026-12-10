import Link from "next/link";
import { Compass } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <span className="mb-4 flex size-12 items-center justify-center rounded-full bg-foreground/[0.06] text-muted-foreground">
        <Compass className="size-5" />
      </span>
      <h1 className="text-xl font-semibold">Seite nicht gefunden</h1>
      <p className="mt-1 text-sm text-muted-foreground">Die angeforderte Seite existiert nicht oder wurde verschoben.</p>
      <Link href="/dashboard" className={buttonVariants({ className: "mt-6" })}>
        Zum Dashboard
      </Link>
    </div>
  );
}
