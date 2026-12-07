import Link from "next/link";
import { ChevronLeft } from "lucide-react";

export function PageTitle({ title, back }: { title: string; back?: string }) {
  return (
    <div className="flex h-12 items-center gap-1 px-4">
      {back && (
        <Link
          href={back}
          aria-label="Back"
          className="pressable -ml-3 flex size-12 items-center justify-center rounded-2xl text-muted"
        >
          <ChevronLeft className="size-6" />
        </Link>
      )}
      <h1 className="text-[22px] font-semibold tracking-tight">{title}</h1>
    </div>
  );
}
