"use client";

import { Loader2, ShoppingBag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { createNotebookOrder, type NotebookId } from "@/features/pro/notebooks";
import { localePath, type Locale } from "@/lib/i18n";

// Nút mua một cuốn (hoặc "all" = trọn bộ): tạo đơn VietQR ở API (POST /api/notebooks/{id}/orders, features/pro/notebooks.ts)
// rồi sang trang thanh toán Pro sẵn có (/me/pro/): trang đó hiện QR của đơn đang mở, kể cả đơn sổ tay, và báo đã chuyển khoản
// qua cùng /pro/orders/{code}/claim. Khách: đi đăng nhập rồi quay lại đúng trang này.
export function BuyNotebookButton({
  id,
  locale,
  label,
  labels,
  variant = "default",
}: {
  id: NotebookId | "all";
  locale: Locale;
  label: string;
  labels: { owned: string; failed: string };
  variant?: "default" | "outline";
}) {
  const { user } = useCurrentUser();
  const router = useRouter();
  const [isBusy, setIsBusy] = useState(false);

  async function buy() {
    if (!user) {
      router.push(`${localePath(locale, "/login/")}?next=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    setIsBusy(true);
    try {
      await createNotebookOrder(id, locale);
      router.push(localePath(locale, "/me/pro/"));
    } catch (error) {
      setIsBusy(false);
      toast.error(error instanceof ApiError && error.status === 409 ? labels.owned : labels.failed);
    }
  }

  return (
    <Button size="lg" variant={variant} onClick={buy} disabled={isBusy} aria-busy={isBusy}>
      {isBusy ? <Loader2 className="animate-spin" /> : <ShoppingBag />}
      {label}
    </Button>
  );
}
