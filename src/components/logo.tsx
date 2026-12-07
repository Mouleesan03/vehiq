import { cn } from "@/lib/utils";

/** Vehiq "V" mark. Uses the accent colour. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("size-10", className)} aria-hidden>
      <defs>
        <linearGradient id="vq-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--accent)" />
          <stop offset="1" stopColor="color-mix(in oklab, var(--accent) 55%, #22d3ee)" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill="url(#vq-g)" />
      <path
        d="M17 19.5h8.2L32 38.4l6.8-18.9H47L36.2 46h-8.4z"
        fill="#fff"
      />
    </svg>
  );
}
