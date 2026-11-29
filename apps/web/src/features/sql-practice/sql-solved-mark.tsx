"use client";

import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import type { Locale } from "@/lib/i18n";
import { progressKey } from "./attempts";
import { sqlStrings } from "./strings";

// Dấu tích "đã làm đúng" của một bài SQL (kho tiến độ `solved["sql:<slug>"]`, đồng bộ theo tài khoản).
export function SqlSolvedMark({ locale, slug, fallback }: { locale: Locale; slug: string; fallback?: ReactNode }) {
  const store = useProgress();
  const isHydrated = useHydrated();
  if (!isHydrated || !store.solved?.[progressKey(slug)]) return <>{fallback ?? null}</>;
  return (
    <span className="mt-1 text-success" title={sqlStrings(locale).solved}>
      <Check className="size-4" strokeWidth={3} aria-hidden="true" />
      <span className="sr-only">{sqlStrings(locale).solved}</span>
    </span>
  );
}

