"use client";

import { Check, Minus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/features/api/client";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { PriceTag } from "./price-tag";
import { cheapestPlan, type ProPlan } from "./types";

// Trang /pro (01/12/2026, chủ dự án: "feature so sánh kiểu pricing"): ba cột Khách · Thành viên · Pro, rồi bảng quyền lợi.
// Công khai và lập chỉ mục. Giá lấy từ GET /api/pro/plans (công khai, có ưu đãi đang chạy); "Gói hiện tại" theo
// useCurrentUser, nên quản trị đang "xem với vai trò" cũng thấy đúng cột của vai trò đó.

type Tier = "guest" | "member" | "pro";
type Cell = boolean | string;
type Row = { label: string; cells: [Cell, Cell, Cell] };

function strings(locale: Locale, free: number, pro: number) {
  return locale === "vi"
    ? {
        tiers: {
          guest: { name: "Khách", price: "0đ", note: "Không cần tài khoản", body: "Đọc thử thẻ chốt của câu miễn phí và làm trắc nghiệm.", cta: "Đọc thử ngay" },
          member: { name: "Thành viên", price: "Miễn phí", note: "Đăng ký bằng Google hoặc email", body: "Đọc đủ đáp án câu miễn phí, lưu tiến độ, ôn theo lịch, lộ trình và mô phỏng.", cta: "Tạo tài khoản" },
          pro: { name: "Pro", note: "Trả một lần, không tự gia hạn", body: "Mở mọi câu chuyên sâu, phỏng vấn thử bấm giờ và chấm bài tự động.", cta: "Mở khoá Pro" },
        },
        current: "Gói hiện tại",
        using: "Đang dùng",
        popular: "Đáng tiền nhất",
        loadingPrice: "Đang tải giá…",
        tableTitle: "So sánh chi tiết",
        feature: "Quyền lợi",
        groups: [
          {
            title: "Phỏng vấn",
            rows: [
              { label: `${free} câu miễn phí`, cells: ["Thẻ chốt", "Đáp án đầy đủ", "Đáp án đầy đủ"] },
              { label: `${pro} câu chuyên sâu (bí kíp)`, cells: [false, false, "Đáp án đầy đủ, code mẫu"] },
              { label: "Trắc nghiệm", cells: ["Câu miễn phí", "Câu miễn phí", "Mọi câu"] },
              { label: "Lướt nhanh thẻ chốt", cells: [false, true, true] },
              { label: "Ôn lại theo lịch (lặp lại ngắt quãng)", cells: [false, "Câu miễn phí", "Mọi câu"] },
              { label: "Phỏng vấn thử bấm giờ, tự chấm", cells: [false, false, true] },
            ],
          },
          {
            title: "Học và luyện",
            rows: [
              { label: "Bài viết, từ vựng", cells: [true, true, true] },
              { label: "Lộ trình học, mô phỏng kiến trúc", cells: [false, true, true] },
              { label: "Bài tập: đọc đề, làm bài, chạy SQL", cells: [false, true, true] },
              { label: "Chạy code, nộp bài chấm tự động, lời giải", cells: [false, false, true] },
            ],
          },
          {
            title: "Tài khoản",
            rows: [
              { label: "Lưu tiến độ và câu đã lưu", cells: [false, true, true] },
              { label: "Bảng xếp hạng, hồ sơ công khai", cells: [false, true, true] },
            ],
          },
        ] satisfies { title: string; rows: Row[] }[],
        request: "Đang tìm việc, chưa tiện trả phí?",
        requestAction: "Xin mở Pro miễn phí",
        yes: "Có",
        no: "Không",
      }
    : {
        tiers: {
          guest: { name: "Guest", price: "0đ", note: "No account needed", body: "Read the key cards of free questions and take the quiz.", cta: "Try it now" },
          member: { name: "Member", price: "Free", note: "Sign up with Google or email", body: "Full answers to free questions, saved progress, scheduled review, roadmap and simulations.", cta: "Create an account" },
          pro: { name: "Pro", note: "One payment, no auto-renewal", body: "Every in-depth question, timed mock interviews and automatic grading.", cta: "Unlock Pro" },
        },
        current: "Your plan",
        using: "Current plan",
        popular: "Best value",
        loadingPrice: "Loading price…",
        tableTitle: "Compare in detail",
        feature: "Feature",
        groups: [
          {
            title: "Interview",
            rows: [
              { label: `${free} free questions`, cells: ["Key card", "Full answer", "Full answer"] },
              { label: `${pro} in-depth questions`, cells: [false, false, "Full answer, sample code"] },
              { label: "Quiz", cells: ["Free questions", "Free questions", "Every question"] },
              { label: "Skim key cards", cells: [false, true, true] },
              { label: "Scheduled review (spaced repetition)", cells: [false, "Free questions", "Every question"] },
              { label: "Timed mock interview, self-graded", cells: [false, false, true] },
            ],
          },
          {
            title: "Learn and practise",
            rows: [
              { label: "Posts, vocabulary", cells: [true, true, true] },
              { label: "Roadmap, architecture simulations", cells: [false, true, true] },
              { label: "Exercises: read, solve, run SQL", cells: [false, true, true] },
              { label: "Run code, auto-graded submissions, solutions", cells: [false, false, true] },
            ],
          },
          {
            title: "Account",
            rows: [
              { label: "Saved progress and bookmarks", cells: [false, true, true] },
              { label: "Leaderboard, public profile", cells: [false, true, true] },
            ],
          },
        ] satisfies { title: string; rows: Row[] }[],
        request: "Job hunting and can't pay right now?",
        requestAction: "Ask for free Pro",
        yes: "Yes",
        no: "No",
      };
}

const TIERS: Tier[] = ["guest", "member", "pro"];
const CHECKOUT = "/me/pro/";

function usePlans(locale: Locale) {
  const [plans, setPlans] = useState<ProPlan[] | null>(null);
  useEffect(() => {
    let isCancelled = false;
    api<{ plans: ProPlan[] }>(`/pro/plans?locale=${locale}`)
      .then((value) => !isCancelled && setPlans(value.plans))
      .catch(() => !isCancelled && setPlans([]));
    return () => {
      isCancelled = true;
    };
  }, [locale]);
  return plans;
}

function CellValue({ value, yes, no }: { value: Cell; yes: string; no: string }) {
  if (value === true) return <Check className="mx-auto size-4 text-primary" aria-label={yes} />;
  if (value === false) return <Minus className="mx-auto size-4 text-muted-foreground/60" aria-label={no} />;
  return <span className="text-ui text-foreground">{value}</span>;
}

export function PlansCompare({ locale, free, pro }: { locale: Locale; free: number; pro: number }) {
  const t = strings(locale, free, pro);
  const { user, isLoading } = useCurrentUser();
  const plans = usePlans(locale);
  const current: Tier | null = isLoading ? null : !user ? "guest" : isProUser(user) ? "pro" : "member";
  const sorted = plans ? [...plans].sort((a, b) => a.months - b.months) : [];
  const cheapest = plans?.length ? cheapestPlan(plans) : null;
  const href: Record<Tier, string> = {
    guest: localePath(locale, "/interview/"),
    member: `${localePath(locale, "/signup/")}?next=${encodeURIComponent(localePath(locale, "/interview/"))}`,
    pro: localePath(locale, CHECKOUT),
  };

  return (
    <div className="mt-8 grid min-w-0 grid-cols-1 gap-12">
      <ul className="grid gap-4 md:grid-cols-3">
        {TIERS.map((tier) => {
          const info = t.tiers[tier];
          const isPro = tier === "pro";
          const isCurrent = tier === current;
          return (
            <li key={tier} className={cn("relative flex flex-col border bg-card p-6", isPro ? "border-primary ring-1 ring-primary" : "border-border")}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-item text-foreground">{info.name}</h2>
                {isCurrent ? (
                  <span className="bg-muted px-2 py-0.5 text-meta font-semibold text-foreground">{t.current}</span>
                ) : (
                  isPro && <span className="bg-primary px-2 py-0.5 text-meta font-semibold text-primary-foreground">{t.popular}</span>
                )}
              </div>
              <div className="mt-4 min-h-16">
                {isPro ? (
                  plans === null ? (
                    <span className="text-ui text-muted-foreground">{t.loadingPrice}</span>
                  ) : (
                    <div className="grid gap-2">
                      {sorted.map((plan) => (
                        <PriceTag key={plan.code} locale={locale} plan={plan} className={cn("block", plan === cheapest ? "text-subhead" : "text-ui")} />
                      ))}
                    </div>
                  )
                ) : (
                  <span className="text-subhead font-bold text-foreground">{"price" in info ? info.price : ""}</span>
                )}
                <p className="mt-1 text-meta text-muted-foreground">{info.note}</p>
              </div>
              <p className="mt-4 text-desc text-muted-foreground">{info.body}</p>
              <div className="mt-auto pt-6">
                {isCurrent && tier !== "guest" ? (
                  <Button variant="outline" className="w-full" disabled>
                    {t.using}
                  </Button>
                ) : (
                  <Button asChild variant={isPro ? "default" : "outline"} className="w-full">
                    <Link href={href[tier]} prefetch={false}>
                      {info.cta}
                    </Link>
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <section aria-labelledby="compare-title" className="min-w-0">
        <h2 id="compare-title" className="text-subhead text-foreground">
          {t.tableTitle}
        </h2>
        <div className="mt-4 overflow-x-auto border border-border bg-card">
          <table className="w-full min-w-[36rem] border-collapse text-left">
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="px-4 py-3 text-label text-muted-foreground">
                  {t.feature}
                </th>
                {TIERS.map((tier) => (
                  <th key={tier} scope="col" className={cn("w-[22%] px-4 py-3 text-center text-ui font-semibold", tier === "pro" ? "bg-primary/5 text-primary" : "text-foreground")}>
                    {t.tiers[tier].name}
                  </th>
                ))}
              </tr>
            </thead>
            {t.groups.map((group) => (
              <tbody key={group.title}>
                <tr className="border-b border-border bg-muted/50">
                  <th scope="colgroup" colSpan={4} className="px-4 py-2 text-meta font-semibold tracking-wide text-muted-foreground uppercase">
                    {group.title}
                  </th>
                </tr>
                {group.rows.map((row) => (
                  <tr key={row.label} className="border-b border-border last:border-b-0">
                    <th scope="row" className="px-4 py-3 text-ui font-normal text-foreground">
                      {row.label}
                    </th>
                    {row.cells.map((cell, index) => (
                      <td key={TIERS[index]} className={cn("px-4 py-3 text-center", index === 2 && "bg-primary/5")}>
                        <CellValue value={cell} yes={t.yes} no={t.no} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
        <p className="mt-4 text-ui text-muted-foreground">
          {t.request}{" "}
          <Link href={`${localePath(locale, CHECKOUT)}#pro-request`} prefetch={false} className="font-semibold text-primary underline-offset-4 hover:underline">
            {t.requestAction}
          </Link>
        </p>
      </section>
    </div>
  );
}
