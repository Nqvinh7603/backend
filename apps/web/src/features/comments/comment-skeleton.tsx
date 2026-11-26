import { Skeleton } from "@/components/ui/skeleton";

// Khung chờ cùng nhịp với một bình luận (avatar, tên, hai dòng chữ).
export function CommentSkeleton({ label }: { label: string }) {
  return (
    <div className="flex flex-col gap-5 py-4" role="status" aria-busy="true">
      <span className="sr-only">{label}</span>
      <Skeleton className="h-24 w-full" />
      {[0, 1].map((index) => (
        <div key={index} className="flex gap-3" aria-hidden="true">
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}
