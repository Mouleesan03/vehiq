import { cn } from "@/lib/utils";

/** Vehiq mark — same artwork as the app icon (navy, glow, gradient V, scan corners). */
export function LogoMark({ className }: { className?: string }) {
  const i = 118;
  const L = 62;
  const e = 512 - i;
  return (
    <svg viewBox="0 0 512 512" className={cn("size-10 rounded-[22%]", className)} aria-hidden>
      <defs>
        <linearGradient id="vq-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="color-mix(in oklab, var(--accent) 22%, #0b0d18)" />
          <stop offset="1" stopColor="#06070b" />
        </linearGradient>
        <radialGradient id="vq-glow" cx="0.5" cy="0.56" r="0.5">
          <stop offset="0" stopColor="var(--accent)" stopOpacity="0.55" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="vq-v" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="color-mix(in oklab, var(--accent) 45%, #ffffff)" />
        </linearGradient>
        <linearGradient id="vq-br" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="color-mix(in oklab, var(--accent) 55%, #22d3ee)" />
          <stop offset="1" stopColor="var(--accent)" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="112" fill="url(#vq-bg)" />
      <rect width="512" height="512" rx="112" fill="url(#vq-glow)" />
      <g fill="none" stroke="url(#vq-br)" strokeWidth="20" strokeLinecap="round" strokeLinejoin="round">
        <path d={`M${i} ${i + L}V${i}H${i + L}`} />
        <path d={`M${e - L} ${i}H${e}V${i + L}`} />
        <path d={`M${i} ${e - L}V${e}H${i + L}`} />
        <path d={`M${e - L} ${e}H${e}V${e - L}`} />
      </g>
      <path d="M168 170h58l30 104 30-104h58l-58 172h-60z" fill="url(#vq-v)" />
    </svg>
  );
}
