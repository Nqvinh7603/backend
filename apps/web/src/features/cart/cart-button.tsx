"use client";

import { ShoppingCart } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { CART_PATH } from "./href";
import { parseCart, useCartRaw } from "./store";
import { cartStrings } from "./strings";

// Icon giỏ hàng ở thanh trên cùng. Chấm báo có món nằm đè lên icon nên hiện ra không đẩy các nút bên cạnh.
export function CartButton({ locale }: { locale: Locale }) {
  const t = cartStrings(locale);
  const hasItem = parseCart(useCartRaw() ?? null) !== null;
  return (
    <Link href={localePath(locale, CART_PATH)} prefetch={false} aria-label={hasItem ? t.cartLabelFull : t.cartLabel} className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "relative text-muted-foreground")}>
      <ShoppingCart />
      {hasItem && (
        <span aria-hidden="true" className="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-primary text-[0.625rem] leading-none font-semibold text-primary-foreground tabular-nums">
          1
        </span>
      )}
    </Link>
  );
}
