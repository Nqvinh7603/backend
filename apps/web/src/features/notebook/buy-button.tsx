import { ShoppingBag } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { notebookCartHref } from "@/features/cart/href";
import type { NotebookId } from "@/features/pro/notebooks";
import type { Locale } from "@/lib/i18n";

// Nút mua một cuốn (hoặc "all" = trọn bộ): tới giỏ hàng (/cart/), khách xem lại đơn và đồng ý ở đó rồi mới có đơn.
export function BuyNotebookButton({ id, locale, label, variant = "default" }: { id: NotebookId | "all"; locale: Locale; label: string; variant?: "default" | "outline" }) {
  return (
    <Button asChild size="lg" variant={variant}>
      <Link href={notebookCartHref(locale, id)} prefetch={false}>
        <ShoppingBag />
        {label}
      </Link>
    </Button>
  );
}
