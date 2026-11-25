"use client";

import { Bookmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import { setSaved } from "@/features/progress/store";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { isSaved, savedKey, type SavedKind } from "./saved";

const strings = {
  vi: { save: "Lưu", saved: "Đã lưu", saveLabel: "Lưu để đọc lại", unsaveLabel: "Bỏ lưu" },
  en: { save: "Save", saved: "Saved", saveLabel: "Save for later", unsaveLabel: "Remove from saved" },
};

// Nút "Lưu" cạnh nút Chia sẻ, cùng kiểu nút ghost nhỏ. Lưu vào kho tiến độ (khách lưu trên máy, đăng nhập thì đồng bộ).
// `compact`: màn hẹp chỉ hiện icon, như ShareButton.
export function SaveButton({ locale, kind, id, compact, className }: { locale: Locale; kind: SavedKind; id: string; compact?: boolean; className?: string }) {
  const text = strings[locale];
  const store = useProgress();
  const isHydrated = useHydrated();
  const key = savedKey(kind, id);
  const isOn = isHydrated && isSaved(store, key);
  return (
    <Button
      variant="ghost"
      size="sm"
      aria-pressed={isOn}
      title={isOn ? text.unsaveLabel : text.saveLabel}
      disabled={!isHydrated}
      onClick={() => setSaved(key, !isOn)}
      className={cn("h-9 gap-1.5 px-2.5 text-[14px] font-medium text-muted-foreground hover:text-foreground", isOn && "text-primary hover:text-primary", className)}
    >
      <Bookmark className={cn("size-4", isOn && "fill-current")} />
      <span className={cn(compact && "max-sm:sr-only")}>{isOn ? text.saved : text.save}</span>
    </Button>
  );
}
