"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { revalidateDeletedShare } from "./actions";

const strings = {
  vi: { delete: "Xoá thẻ", confirm: "Bấm lần nữa để xoá", deleting: "Đang xoá…", failed: "Chưa xoá được. Thử lại sau." },
  en: { delete: "Delete card", confirm: "Click again to delete", deleting: "Deleting…", failed: "Couldn't delete. Try again later." },
};

// Nút xoá thẻ của chính mình (hộp thoại chia sẻ và trang /s/<mã>/ khi người xem là chủ nhân): bấm hai lần cho khỏi xoá nhầm.
// DELETE /api/shares/<mã> rồi bỏ bản cache của trang và ảnh (revalidateDeletedShare); sau đó trang công khai ghi "đã xoá".
export function ShareDeleteButton({ locale, id, onDeleted, compact = false }: { locale: Locale; id: string; onDeleted: () => void; compact?: boolean }) {
  const t = strings[locale];
  const [step, setStep] = useState<"idle" | "confirm" | "busy">("idle");
  const [error, setError] = useState(false);

  async function remove() {
    setStep("busy");
    setError(false);
    try {
      await api(`/shares/${id}`, { method: "DELETE" });
      await revalidateDeletedShare(id).catch(() => false);
      onDeleted();
    } catch {
      setError(true);
      setStep("idle");
    }
  }

  return (
    <Button
      type="button"
      size="sm"
      variant={step === "idle" ? "ghost" : "destructive"}
      disabled={step === "busy"}
      aria-live="polite"
      onClick={() => (step === "idle" ? setStep("confirm") : void remove())}
      onBlur={() => step === "confirm" && setStep("idle")}
      className={step === "idle" ? "text-muted-foreground" : undefined}
    >
      <Trash2 />
      {/* Màn hẹp: lúc đầu chỉ có biểu tượng để nút nằm cùng hàng "Sao chép link · Tải ảnh" (hiện ra sau không đẩy trang). */}
      <span className={step === "idle" && !error && compact ? "max-sm:sr-only" : undefined}>{error ? t.failed : step === "busy" ? t.deleting : step === "confirm" ? t.confirm : t.delete}</span>
    </Button>
  );
}
