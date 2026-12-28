import { LockKeyhole } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ProLockPanel } from "@/features/pro/lock-panel";
import { upsellStrings } from "@/features/pro/upsell-strings";
import type { OutlineItem } from "../paywall";

// Chỗ cắt của bài Pro (bản phần đầu bài): dải mờ dần đè lên mấy dòng cuối của phần đầu bài, rồi bảng mời Pro dùng chung
// (features/pro/lock-panel, variant "post") mang theo mục lục khoá của phần còn lại. Mục lục chỉ có tên các mục (h2 / h3),
// không một chữ nào của thân bài: đủ để biết phần sau nói gì mà không lộ nội dung.
// className: PAYWALL_CLASS, khối mà JSON-LD (hasPart.cssSelector) chỉ là phần bị khoá.
export function PostPaywall({ locale, access, minutes, outline, trialHref, isLesson = false, className }: { locale: Locale; access: "pro" | "pro_only"; minutes: number; outline: OutlineItem[]; trialHref: string; isLesson?: boolean; className?: string }) {
  const text = upsellStrings(locale).post;
  const list = outline.length > 0 && (
    <div className="mt-5">
      <h3 className="text-label text-muted-foreground">{text.outline}</h3>
      <ol className="mt-2 overflow-clip rounded-xl border border-border px-3">
        {outline.slice(0, 12).map((item, index) => (
          <li key={`${index}-${item.text}`} className={cn("flex items-center gap-2.5 border-b border-border py-2 text-ui text-muted-foreground last:border-b-0", item.depth === 3 && "pl-6")}>
            <LockKeyhole className="size-3.5 shrink-0 text-muted-foreground/70" aria-hidden="true" />
            <span className="line-clamp-1 min-w-0">{item.text}</span>
          </li>
        ))}
        {outline.length > 12 && <li className="py-2 pl-6 text-meta text-muted-foreground">+{outline.length - 12}</li>}
      </ol>
    </div>
  );
  return (
    <section className={cn("relative mt-2", className)} data-paywall={access}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 -top-28 h-28 bg-gradient-to-b from-transparent to-background" />
      <ProLockPanel locale={locale} variant="post" post={{ access, minutes, outline: list, trialHref, isLesson }} />
    </section>
  );
}
