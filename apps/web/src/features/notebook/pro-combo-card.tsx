"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { useCurrentUser } from "@/features/auth/current-user";
import { apartLine, comboDeal } from "@/features/pro/combo";
import { getNotebookCatalog } from "@/features/pro/notebooks";
import { formatThousands, type ProCombo } from "@/features/pro/types";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { formatVnd } from "./catalog";
import { useOwnsNotebook } from "./owned-badge";
import { notebookStrings } from "./strings";

// Combo Pro 3 tháng + trọn bộ sổ tay (11/12/2026) dưới lưới mục lục. Trang tĩnh: giá và phần tiết kiệm lấy từ
// GET /api/notebooks/catalog (proCombo), không có (chưa tới ngày bán, đã có đủ bộ, Pro trọn đời) thì không vẽ gì.
// Mua: sang trang thanh toán Pro với ?plan=<mã combo> (trang đó tự tạo đơn và hiện QR); khách đăng nhập trước.
export function ProComboCard({ locale }: { locale: Locale }) {
  const text = notebookStrings(locale);
  const { user } = useCurrentUser();
  const [combo, setCombo] = useState<ProCombo | null>(null);
  // Đọc được cả bộ nhờ quyền (chủ site, nhân sự) thì API vẫn trả combo: không mời mua thứ đang có.
  const ownsAll = useOwnsNotebook("all");
  const userId = user?.id ?? null;
  useEffect(() => {
    let isLive = true;
    getNotebookCatalog(locale)
      .then((catalog) => isLive && setCombo(catalog.proCombo ?? null))
      .catch(() => isLive && setCombo(null));
    return () => {
      isLive = false;
    };
  }, [locale, userId]);
  if (!combo || ownsAll) return null;
  const deal = comboDeal(combo);
  const isCheaper = deal !== null && deal.savingVnd > 0;
  const apart = apartLine(deal, locale);
  const checkout = `${localePath(locale, "/me/pro/")}?plan=${combo.code}`;
  const href = user ? checkout : `${localePath(locale, "/login/")}?next=${encodeURIComponent(checkout)}`;
  return (
    <section aria-labelledby="pro-combo" className="mt-12 flex flex-col gap-5 rounded-3xl border border-primary/15 bg-primary-light p-5 sm:flex-row sm:items-center sm:justify-between sm:p-8">
      <div className="min-w-0">
        <h2 id="pro-combo" className="flex flex-wrap items-center gap-2 text-heading text-foreground">
          {combo.name}
          {isCheaper && <span className="text-ui font-semibold text-primary">{text.proComboSaving(formatThousands(deal.savingVnd))}</span>}
        </h2>
        <p className="mt-2 max-w-prose text-lead text-foreground">{text.proComboLead}</p>
        {apart && <p className="mt-1 text-ui font-medium text-foreground tabular-nums">{apart}</p>}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-3">
        <span className="text-ui">
          <span className="text-title font-semibold text-foreground tabular-nums">{formatVnd(combo.priceVnd, locale)}</span>
          {isCheaper && <s className="ml-2 text-muted-foreground tabular-nums">{formatVnd(deal.separateVnd, locale)}</s>}
        </span>
        <Link href={href} className={cn(buttonVariants({ size: "lg", variant: "outline" }))}>
          {text.proComboBuy}
        </Link>
      </div>
    </section>
  );
}
