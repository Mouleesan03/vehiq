"use client";

import Link from "next/link";
import { ChevronLeft, Printer } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function StickerActions({ back }: { back: string }) {
  return (
    <div className="no-print mt-6 space-y-2">
      <Button size="lg" className="w-full" onClick={() => window.print()}>
        <Printer /> Print sticker
      </Button>
      <Link href={back} className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "w-full")}>
        <ChevronLeft /> Back
      </Link>
    </div>
  );
}
