import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="px-4 pt-12">
      <div className="flex flex-col items-center">
        <Skeleton className="h-[62px] w-64 rounded-2xl" />
        <Skeleton className="mt-4 h-6 w-20 rounded-full" />
        <Skeleton className="mt-5 h-7 w-48" />
        <Skeleton className="mt-2 h-5 w-32" />
      </div>
      <div className="mt-6 grid grid-cols-2 gap-2.5">
        <Skeleton className="h-16 rounded-2xl" />
        <Skeleton className="h-16 rounded-2xl" />
      </div>
      <Skeleton className="mt-6 h-36 rounded-3xl" />
    </div>
  );
}
