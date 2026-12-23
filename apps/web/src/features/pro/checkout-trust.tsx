"use client";

import { Bug, Mail } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { reportFunnel } from "@/features/activation/funnel";
import { openFeedback } from "@/features/companion/store";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { EXIT_REASONS, proofItems, trustStrings, type ExitReason } from "./trust";
import type { SiteProof } from "./types";

// Số thật (API, ≥ 20) trên một dòng, cách nhau bằng dấu chấm giữa. Không có số nào thì không vẽ gì.
// Màn hẹp: mỗi số một dòng (không có dấu chấm đầu dòng khi xuống hàng); từ sm: một hàng có dấu chấm giữa.
export function ProofLine({ locale, proof, className }: { locale: Locale; proof: SiteProof | null | undefined; className?: string }) {
  const items = proofItems(proof, locale);
  if (items.length === 0) return null;
  return (
    <ul className={cn("flex flex-col gap-y-0.5 text-meta text-muted-foreground sm:flex-row sm:flex-wrap sm:gap-x-3", className)}>
      {items.map((item, index) => (
        <li key={item} className="flex items-center gap-3">
          {index > 0 && <span aria-hidden="true" className="max-sm:hidden">·</span>}
          <span className="tabular-nums">{item}</span>
        </li>
      ))}
    </ul>
  );
}

// Ngay dưới QR: chuyển khoản thế nào, Pro mở khi nào, email xác nhận, lỗi thì làm gì (hộp Báo lỗi có sẵn hoặc email).
// text: đơn không phải Pro (khoá học) thay ba câu nói về Pro.
export function PaymentFacts({ locale, autoConfirm, email, text }: { locale: Locale; autoConfirm: boolean; email: string; text?: { auto: string; manual: string; mail: string } }) {
  const t = { ...trustStrings(locale).facts, ...text };
  return (
    <div className="mt-4 border-t border-border pt-3">
      <p className="text-meta font-semibold text-foreground">{t.title}</p>
      <ul className="mt-1 grid gap-0.5 text-meta text-muted-foreground">
        <li>{t.bank}</li>
        <li>{autoConfirm ? t.auto : t.manual}</li>
        <li>{t.mail}</li>
        <li className="flex flex-wrap items-center gap-x-1.5">
          <span>{t.problem}</span>
          <button type="button" onClick={() => openFeedback("BUG")} className="inline-flex cursor-pointer items-center gap-1 font-semibold text-primary underline-offset-4 outline-none hover:underline focus-visible:underline">
            <Bug className="size-3.5" aria-hidden="true" />
            {t.report}
          </button>
          <span>{t.or}</span>
          <a href={`mailto:${email}`} className="inline-flex min-w-0 items-center gap-1 font-semibold text-primary underline-offset-4 wrap-anywhere hover:underline">
            <Mail className="size-3.5 shrink-0" aria-hidden="true" />
            {email}
          </a>
        </li>
      </ul>
    </div>
  );
}

// Các câu hỏi hay gặp trước khi trả tiền. Câu cuối dẫn tới câu hỏi và bài viết miễn phí.
export function CheckoutFaq({ locale, email }: { locale: Locale; email: string }) {
  const t = trustStrings(locale);
  return (
    <div>
      <h3 className="text-ui font-semibold text-foreground">{t.faqTitle}</h3>
      <dl className="mt-2 grid gap-3">
        {t.faq(email).map((item) => (
          <div key={item.q}>
            <dt className="text-ui font-medium text-foreground">{item.q}</dt>
            <dd className="mt-0.5 text-ui text-muted-foreground wrap-anywhere">
              {item.a}
              {item.links && (
                <span className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                  <Link href={localePath(locale, "/interview/")} className="font-semibold text-primary underline-offset-4 hover:underline">
                    {t.freeQuestions}
                  </Link>
                  <Link href={localePath(locale, "/posts/")} className="font-semibold text-primary underline-offset-4 hover:underline">
                    {t.freePosts}
                  </Link>
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

// Hỏi một chạm vì sao chưa trả khi người đã thấy QR rời trang thanh toán (13/12/2026): máy tính khi chuột ra khỏi mép trên
// cửa sổ, mọi máy khi bấm một link trong site để đi chỗ khác (chặn lại, hỏi, rồi đi tiếp dù trả lời hay bỏ qua). Chỉ hỏi một
// lần mỗi lượt mở trang; mở app ngân hàng (rời tab) không hỏi vì đó là lúc đang trả. Câu trả lời là chi tiết của sự kiện
// checkout_exit_reason, xem ở /admin/funnel. Chọn "Lỗi thanh toán" thì mở luôn hộp Báo lỗi.
// onClosed (20/12/2026): trang thanh toán biết hộp đã đóng (trả lời hay bỏ qua) để hiện gợi ý gói rẻ hơn; trả true thì ở lại
// trang (không đi tiếp tới link vừa bấm), dùng khi người mua chọn "Đắt" và có gói rẻ hơn để gợi ý.
export function ExitSurvey({ locale, isActive, onClosed }: { locale: Locale; isActive: boolean; onClosed?: (reason: ExitReason | null) => boolean }) {
  const t = trustStrings(locale).exit;
  const router = useRouter();
  const [isOpen, setOpen] = useState(false);
  const asked = useRef(false);
  const pendingHref = useRef<string | null>(null);

  useEffect(() => {
    if (!isActive) return;
    const ask = () => {
      if (asked.current) return false;
      asked.current = true;
      setOpen(true);
      return true;
    };
    const onMouseOut = (event: MouseEvent) => {
      if (!event.relatedTarget && event.clientY <= 0) ask();
    };
    const onClick = (event: MouseEvent) => {
      if (asked.current || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (!(anchor instanceof HTMLAnchorElement) || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      event.preventDefault();
      event.stopPropagation();
      pendingHref.current = `${url.pathname}${url.search}${url.hash}`;
      ask();
    };
    document.addEventListener("mouseout", onMouseOut);
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("mouseout", onMouseOut);
      document.removeEventListener("click", onClick, true);
    };
  }, [isActive]);

  const close = (reason: ExitReason | null) => {
    setOpen(false);
    if (reason) reportFunnel("checkout_exit_reason", reason);
    const stay = onClosed?.(reason) === true;
    if (reason === "payment_error" || stay) {
      pendingHref.current = null;
      if (reason === "payment_error") openFeedback("BUG");
      return;
    }
    const href = pendingHref.current;
    pendingHref.current = null;
    if (href) router.push(href);
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && close(null)}>
      <DialogContent className="gap-0 p-0 sm:max-w-md">
        <div className="px-6 pt-6 pr-12">
          <DialogTitle className="text-subhead text-foreground">{t.title}</DialogTitle>
          <DialogDescription className="mt-2 text-desc text-muted-foreground">{t.body}</DialogDescription>
        </div>
        <div className="mt-4 grid gap-2 px-6 sm:grid-cols-2">
          {EXIT_REASONS.map((reason) => (
            <Button key={reason} type="button" variant="outline" className="h-11 justify-start md:h-10" onClick={() => close(reason)}>
              {t.reasons[reason]}
            </Button>
          ))}
        </div>
        <div className="mt-4 flex justify-end border-t border-border px-6 py-3">
          <Button type="button" variant="ghost" size="sm" onClick={() => close(null)}>
            {t.skip}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
