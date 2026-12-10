import { cn } from "@/lib/utils";

// Bildmarke: das „C“ von Choice wird mit einem Haken abgehakt (gewähltes Modul).
// Dieselbe Grafik liegt als Favicon unter src/app/icon.svg.
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("size-8 shrink-0", className)} aria-hidden>
      <defs>
        <linearGradient id="choiceftm-logo-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0A84FF" />
          <stop offset="1" stopColor="#5E5CE6" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="url(#choiceftm-logo-bg)" />
      <path d="M44.3 21.7A17 17 0 1 0 44.3 42.3" fill="none" stroke="#fff" strokeWidth={6} strokeLinecap="round" />
      <path d="M25 32.5l6.5 6.5L52 18.5" fill="none" stroke="#86EFAC" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5 font-semibold tracking-tight", className)}>
      <LogoMark className="rounded-[9px] shadow-[0_4px_12px_-4px_rgb(10_132_255/0.6)]" />
      <span className="text-[1.05rem]">
        Choice<span className="text-primary">FTM</span>
      </span>
    </span>
  );
}
