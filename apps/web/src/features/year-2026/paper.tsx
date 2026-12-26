import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";

// Giấy in liên tục: hai dải lỗ kéo giấy hai bên, đường xé đứt nét. Dùng cho cảnh in và tờ kết quả.
export function Paper({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("relative overflow-clip rounded-xl border border-border-strong bg-card px-4 sm:px-5", className)}>
      <Holes className="left-0 border-r" />
      <Holes className="right-0 border-l" />
      {children}
    </div>
  );
}

function Holes({ className }: { className: string }) {
  const id = useId();
  return (
    <svg aria-hidden width="100%" height="100%" className={cn("absolute inset-y-0 h-full w-4 rounded-none sm:w-5 border-dashed border-border-strong", className)}>
      <pattern id={id} width="100%" height="20" patternUnits="userSpaceOnUse">
        <circle cx="50%" cy="12" r="3.5" fill="var(--background)" stroke="var(--border-strong)" />
      </pattern>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}
