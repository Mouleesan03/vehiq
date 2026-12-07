import { cn } from "@/lib/utils";

/** Number-plate style badge. */
export function Plate({ number, size = "md", className }: { number: string; size?: "sm" | "md" | "lg"; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center rounded-[10px] border-2 border-[var(--plate-border)] bg-[var(--plate-bg)] font-mono font-bold tracking-wider whitespace-nowrap text-[var(--plate-fg)] shadow-[inset_0_-2px_0_rgb(0_0_0/0.08)]",
        size === "sm" && "rounded-lg border-[1.5px] px-2 py-0.5 text-[15px]",
        size === "md" && "px-3 py-1 text-xl",
        size === "lg" && "rounded-2xl border-[3px] px-5 py-2.5 text-[clamp(1.75rem,9vw,2.6rem)] leading-none",
        className,
      )}
    >
      {number}
    </span>
  );
}
