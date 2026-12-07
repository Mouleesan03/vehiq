import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center px-4 pt-20 text-center">
      <p className="text-xl font-semibold">Page not found</p>
      <Link href="/" className={buttonVariants({ size: "lg", className: "mt-6" })}>
        Back to search
      </Link>
    </div>
  );
}
