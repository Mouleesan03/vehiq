import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="space-y-5 px-4 pt-14">
      {[0, 1, 2].map((i) => (
        <div key={i}>
          <Skeleton className="mb-2 h-4 w-24" />
          <Skeleton className="h-14 rounded-2xl" />
        </div>
      ))}
    </div>
  );
}
