"use client";

import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { api, type Contribution } from "@/features/api/client";
import { intlLocale } from "@/lib/format";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { contentHref } from "./program";
import { CONTRIBUTE_PATH, contributeStrings } from "./strings";

const STATUS_CLASS: Record<Contribution["status"], string> = {
  PENDING: "text-muted-foreground",
  ACCEPTED: "font-semibold text-success",
  REJECTED: "font-semibold text-destructive",
};

// "Đóng góp của tôi": mọi thứ thành viên đã gửi (chương trình đóng góp lẫn góp ý dưới bài), mới nhất trước, kèm trạng thái,
// lý do khi không nhận, "+30 ngày Pro" khi đã thưởng và link tới nội dung khi đã lên trang.
export function MyContributions({ locale }: { locale: Locale }) {
  const text = contributeStrings(locale);
  const [items, setItems] = useState<Contribution[] | null>(null);
  const [hasError, setError] = useState(false);

  useEffect(() => {
    api<Contribution[]>("/contributions/mine").then(setItems, () => setError(true));
  }, []);

  const date = new Intl.DateTimeFormat(intlLocale(locale), { day: "2-digit", month: "2-digit", year: "numeric" });

  if (hasError) return <p className="rounded-lg bg-destructive/10 px-3 py-2.5 text-ui text-destructive">{text.loadError}</p>;
  if (!items) return <div className="h-40 animate-pulse bg-muted" aria-busy="true" />;
  if (!items.length)
    return (
      <div className="border border-dashed border-border-strong px-5 py-10 text-center">
        <p className="text-desc text-muted-foreground">{text.empty}</p>
        <Button asChild variant="outline" className="mt-4">
          <Link href={localePath(locale, CONTRIBUTE_PATH)}>{text.emptyCta}</Link>
        </Button>
      </div>
    );

  return (
    <ul className="divide-y divide-border border-y border-border">
      {items.map((item) => {
        const href = contentHref(locale, item);
        return (
          <li key={item.id} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-start sm:gap-6">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap gap-x-3 text-meta text-muted-foreground">
                <span>{text.kinds[item.type]}</span>
                <span>
                  {text.sentAt} {date.format(new Date(item.createdAt))}
                </span>
                {item.topic && <span className="font-mono">{item.topic}</span>}
              </p>
              <p className="mt-1 text-item text-foreground">{item.title}</p>
              {item.status === "REJECTED" && item.reviewNote && (
                <p className="mt-2 border-l-2 border-destructive/40 pl-3 text-desc text-muted-foreground">
                  <span className="font-medium text-foreground">{text.reason}:</span> {item.reviewNote}
                </p>
              )}
              {href && (
                <Link href={href} className="mt-2 inline-flex items-center gap-1 text-ui font-medium text-primary underline-offset-4 hover:underline">
                  {text.published}
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                </Link>
              )}
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
              <span className={cn("text-meta", STATUS_CLASS[item.status])}>{text.statuses[item.status]}</span>
              {item.rewardedAt && <span className="text-meta font-semibold text-primary">{text.rewarded}</span>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
