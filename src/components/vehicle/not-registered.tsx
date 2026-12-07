import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Plate } from "./plate";

export function NotRegistered({ number }: { number: string }) {
  return (
    <div className="flex flex-col items-center px-4 pt-8 text-center">
      <Plate number={number.toUpperCase()} size="lg" className="opacity-80" />
      <p className="mt-6 text-xl font-semibold">Not registered yet</p>
      <p className="mt-1 text-[15px] text-muted">No customer is saved for this number.</p>
      <Link
        href={`/add?number=${encodeURIComponent(number)}`}
        className={cn(buttonVariants({ size: "lg" }), "mt-8 w-full")}
      >
        <Plus /> Register this vehicle
      </Link>
      <Link href="/" className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "mt-2 w-full")}>
        <Search /> Back to search
      </Link>
    </div>
  );
}
