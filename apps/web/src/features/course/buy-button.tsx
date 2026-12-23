"use client";

import { Loader2, ShoppingBag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ApiError, api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import type { ProOrder } from "@/features/pro/types";
import { localePath, type Locale } from "@/lib/i18n";
import { courseStrings } from "./strings";

// Tạo đơn khoá học rồi sang trang thanh toán chung (/me/pro/), như nút mua sổ tay: trang đó hiện QR của đơn đang mở.
// Khách: đăng nhập rồi quay lại đúng trang này.
export function BuyCourseButton({ plan, locale, label, variant = "default", className }: { plan: string; locale: Locale; label: string; variant?: "default" | "outline"; className?: string }) {
  const t = courseStrings(locale).buy;
  const { user, isLoading } = useCurrentUser();
  const router = useRouter();
  const [isBusy, setIsBusy] = useState(false);

  async function buy() {
    const signIn = () => router.push(`${localePath(locale, "/login/")}?next=${encodeURIComponent(window.location.pathname)}`);
    // Bấm trước khi biết ai đang xem: cứ gửi, API trả 401 / 403 thì mới đi đăng nhập.
    if (!user && !isLoading) return signIn();
    setIsBusy(true);
    try {
      await api<ProOrder>("/pro/orders", { method: "POST", body: { plan, locale } });
      router.push(`${localePath(locale, "/me/pro/")}?plan=${plan}`);
    } catch (error) {
      setIsBusy(false);
      if (!user && error instanceof ApiError && (error.status === 401 || error.status === 403)) return signIn();
      const code = error instanceof ApiError ? error.code : undefined;
      toast.error(code === "course_owned" ? t.alreadyOwned : code === "order_open" ? t.orderOpen : t.failed);
    }
  }

  return (
    <Button size="lg" variant={variant} className={className} onClick={() => void buy()} disabled={isBusy} aria-busy={isBusy}>
      {isBusy ? <Loader2 className="animate-spin" /> : <ShoppingBag />}
      {label}
    </Button>
  );
}
