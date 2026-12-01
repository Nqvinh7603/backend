"use client";

import { Check, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/features/auth/current-user";
import { localePath, type Locale } from "@/lib/i18n";
import { PriceTag } from "./price-tag";
import { ProRequestForm } from "./request-form";
import { proStrings } from "./strings";
import { cheapestPlan } from "./types";
import { useProStatus } from "./use-pro-status";

export const CHECKOUT_PATH = "/me/pro/";

// Bảng mời Pro ở chỗ lẽ ra là đáp án (câu pro, Phỏng vấn thử, thẻ Ôn lại, nút chạy code): vì sao khoá, Pro mở gì,
// giá thấp nhất (kèm ưu đãi), nút "Mở khoá Pro" sang trang thanh toán và lối "Xin mở Pro miễn phí".
// Không nói tới cấp độ câu: câu khoá hay mở là do cờ truy cập (free / pro) của từng câu.
export function ProLockPanel({ locale, variant }: { locale: Locale; variant: "question" | "mock" | "review" | "runner" | "sql" }) {
  const text = proStrings(locale);
  const { user } = useCurrentUser();
  const { status, setStatus } = useProStatus(locale, Boolean(user));
  const [isRequestOpen, setRequestOpen] = useState(false);
  const copy = {
    question: { title: text.locked.title, body: text.locked.body },
    mock: { title: text.locked.mockTitle, body: text.locked.mockBody },
    review: { title: text.locked.reviewTitle, body: text.locked.reviewBody },
    runner: { title: text.locked.runnerTitle, body: text.locked.runnerBody },
    sql: { title: text.locked.sqlTitle, body: text.locked.sqlBody },
  }[variant];
  const plan = status?.plans.length ? cheapestPlan(status.plans) : null;
  const request = status?.request;

  return (
    <section aria-labelledby={`pro-lock-${variant}`} className="border border-border bg-card">
      <div className="p-5 sm:p-6">
        <p className="flex items-center gap-2 text-label text-primary">
          <LockKeyhole className="size-4" aria-hidden="true" />
          {text.badge}
        </p>
        <h2 id={`pro-lock-${variant}`} className="mt-2 text-subhead text-foreground">
          {copy.title}
        </h2>
        <p className="mt-1.5 max-w-prose text-ui text-muted-foreground">{copy.body}</p>
        {variant !== "review" && (
          <ul className="mt-4 grid gap-1.5 sm:grid-cols-2">
            {text.locked.perks.map((perk) => (
              <li key={perk} className="flex items-start gap-2 text-ui text-foreground">
                <Check className="mt-1 size-3.5 shrink-0 text-success" strokeWidth={2.5} aria-hidden="true" />
                {perk}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
          <Button asChild>
            <Link href={localePath(locale, CHECKOUT_PATH)} prefetch={false}>
              {text.locked.cta}
            </Link>
          </Button>
          {plan && <PriceTag locale={locale} plan={plan} className="text-ui" />}
          <Link href={localePath(locale, "/pro/")} prefetch={false} className="text-ui font-semibold text-primary underline-offset-4 hover:underline">
            {text.locked.compare}
          </Link>
        </div>
      </div>
      {variant !== "review" && (
        <div className="border-t border-border bg-muted/40 px-5 py-4 sm:px-6">
          {isRequestOpen || request?.status === "PENDING" ? (
            <ProRequestForm locale={locale} request={request} onChanged={(next) => setStatus((current) => (current ? { ...current, request: next } : current))} />
          ) : (
            <p className="text-ui text-muted-foreground">
              {text.locked.requestHint}{" "}
              <button type="button" onClick={() => setRequestOpen(true)} className="cursor-pointer font-semibold text-primary underline-offset-4 hover:underline">
                {text.locked.request}
              </button>
            </p>
          )}
        </div>
      )}
    </section>
  );
}
