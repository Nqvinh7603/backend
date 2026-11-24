"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

// Danh sách bài của một chặng, gập sẵn cho trang ngắn. Mở khi bấm, hoặc khi URL trỏ tới chặng này (#id từ thanh tổng quan).
export function StageDisclosure({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const openIfTarget = () => {
      if (ref.current && decodeURIComponent(location.hash.slice(1)) === id) ref.current.open = true;
    };
    openIfTarget();
    addEventListener("hashchange", openIfTarget);
    return () => removeEventListener("hashchange", openIfTarget);
  }, [id]);
  return (
    <details ref={ref} className="group mt-5 border-t border-border">
      <summary className="flex h-12 cursor-pointer list-none items-center gap-2 text-[15px] font-medium text-primary [&::-webkit-details-marker]:hidden">
        <ChevronDown className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
        {label}
      </summary>
      {children}
    </details>
  );
}
