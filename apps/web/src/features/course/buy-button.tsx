"use client";

import { ShoppingBag } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { cartHref } from "@/features/cart/href";
import type { Locale } from "@/lib/i18n";

// Nút mua khoá học: tới giỏ hàng (/cart/), khách xem lại đơn và đồng ý ở đó rồi mới có đơn. Khách chưa đăng nhập cũng xem được.
export function BuyCourseButton({ plan, locale, label, variant = "default", className }: { plan: string; locale: Locale; label: string; variant?: "default" | "outline"; className?: string }) {
  return (
    <Button asChild size="lg" variant={variant} className={className}>
      <Link href={cartHref(locale, plan)} prefetch={false}>
        <ShoppingBag />
        {label}
      </Link>
    </Button>
  );
}
