"use client";

import { Check, Minus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/features/api/client";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import { communityStrings } from "@/features/community/community";
import { CommunityLink } from "@/features/community/community-link";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { planNote, POPULAR_PLAN } from "./plan-note";
import { PlanNoteLines, PopularBadge } from "./plan-note-view";
import { PriceTag } from "./price-tag";
import { proStrings } from "./strings";
import { maxPlansOnly, maxStrings } from "./max";
import { cheapestPlan, planOrder, proPlansOnly, type ProPlan } from "./types";
import { planPrice } from "./voucher";

// Trang /pro (01/12/2026, chủ dự án: "feature so sánh kiểu pricing"): ba cột Khách · Thành viên · Pro, rồi bảng quyền lợi.
// Công khai và lập chỉ mục. Giá lấy từ GET /api/pro/plans (công khai, có ưu đãi đang chạy); "Gói hiện tại" theo
// useCurrentUser, nên quản trị đang "xem với vai trò" cũng thấy đúng cột của vai trò đó.

// max: cột Pro Max · Thực chiến, chỉ hiện khi API bán gói Max (đã ra mắt, hoặc nhân sự xem trước).
type Tier = "guest" | "member" | "pro" | "max";
type Cell = boolean | string;
type Row = { label: string; cells: Cell[] };

function strings(locale: Locale, free: number, pro: number) {
  const community = communityStrings(locale);
  return locale === "vi"
    ? {
        tiers: {
          guest: { name: "Khách", price: "0đ", note: "Không cần tài khoản", body: "Đọc thử thẻ chốt của câu miễn phí và làm trắc nghiệm.", cta: "Đọc thử ngay" },
          member: { name: "Thành viên", price: "Miễn phí", note: "Đăng ký bằng Google hoặc email", body: "Đọc đủ đáp án câu miễn phí, lưu tiến độ, ôn theo lịch, lộ trình và mô phỏng.", cta: "Tạo tài khoản" },
          pro: { name: "Pro", note: "Trả một lần cho cả kỳ", body: "Mở mọi câu chuyên sâu, phỏng vấn thử bấm giờ và chấm bài tự động.", cta: "Mở khoá Pro" },
          max: { name: "Pro Max · Thực chiến", note: "Chạy trên Pro: Pro còn lại được giữ, chạy tiếp khi Max hết", body: "Mọi thứ của Pro, cộng mọi bài Review PR, mọi lab xử lý sự cố và huy hiệu kỹ năng trên hồ sơ.", cta: "Chọn Pro Max" },
        },
        // Nhóm quyền lợi riêng của Max (ma trận chủ dự án duyệt 09/12/2026). Dự án thực chiến đầy đủ chưa có: ghi thật "Sắp có".
        maxGroup: {
          title: "Thực chiến",
          rows: [
            { label: "Review PR do AI viết (tìm lỗi như reviewer thật)", cells: [false, "1 bài thử", "3 bài thử", "Mọi bài"] },
            { label: "Lab xử lý sự cố", cells: [false, "1 bài thử", "3 bài thử", "Mọi bài"] },
            { label: "Dự án thực chiến đầy đủ", cells: [false, false, false, "Sắp có"] },
            { label: "Huy hiệu kỹ năng trên hồ sơ", cells: [false, false, false, true] },
          ] satisfies Row[],
        },
        maxQ: "Đang có Pro mà mua Max thì sao?",
        maxA: "Pro còn lại của bạn được giữ nguyên, tạm dừng trong lúc Max chạy và chạy tiếp khi Max hết. Có Pro trọn đời thì mua Max được giảm 20%. Không tự gia hạn, không hoàn tiền.",
        current: "Gói hiện tại",
        using: "Đang dùng",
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
              { label: community.proRow, cells: [community.proCells[0], community.proCells[1], community.proCells[2]] },
            ],
          },
        ] satisfies { title: string; rows: Row[] }[],
        // Câu hỏi về gói trọn đời: nói thật, không hứa gì hơn việc site còn chạy.
        lifetimeQ: "Pro trọn đời kéo dài bao lâu?",
        lifetimeA: "Trả một lần, dùng suốt thời gian SteelReed còn hoạt động. Không gia hạn, không thu thêm.",
        request: "Đang tìm việc, chưa tiện trả phí?",
        requestAction: "Xin mở Pro miễn phí",
        yes: "Có",
        no: "Không",
      }
    : {
        tiers: {
          guest: { name: "Guest", price: "0đ", note: "No account needed", body: "Read the key cards of free questions and take the quiz.", cta: "Try it now" },
          member: { name: "Member", price: "Free", note: "Sign up with Google or email", body: "Full answers to free questions, saved progress, scheduled review, roadmap and simulations.", cta: "Create an account" },
          pro: { name: "Pro", note: "One payment per period", body: "Every in-depth question, timed mock interviews and automatic grading.", cta: "Unlock Pro" },
          max: { name: "Pro Max", note: "Runs on top of Pro: remaining Pro is kept and resumes after Max", body: "Everything in Pro, plus every Review PR exercise, every incident lab and skill badges on your profile.", cta: "Choose Pro Max" },
        },
        maxGroup: {
          title: "Hands-on",
          rows: [
            { label: "Review AI-written PRs (find bugs like a real reviewer)", cells: [false, "1 trial", "3 trials", "Every one"] },
            { label: "Incident labs", cells: [false, "1 trial", "3 trials", "Every one"] },
            { label: "Full real-world projects", cells: [false, false, false, "Coming soon"] },
            { label: "Skill badges on your profile", cells: [false, false, false, true] },
          ] satisfies Row[],
        },
        maxQ: "I already have Pro. What happens if I buy Max?",
        maxA: "Your remaining Pro is kept: it pauses while Max runs and resumes when Max ends. Lifetime Pro members get 20% off Max. No auto-renewal, no refunds.",
        current: "Your plan",
        using: "Current plan",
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
              { label: community.proRow, cells: [community.proCells[0], community.proCells[1], community.proCells[2]] },
            ],
          },
        ] satisfies { title: string; rows: Row[] }[],
        lifetimeQ: "How long does Lifetime Pro last?",
        lifetimeA: "Pay once and use it for as long as SteelReed runs. No renewals, no extra charges.",
        request: "Job hunting and can't pay right now?",
        requestAction: "Ask for free Pro",
        yes: "Yes",
        no: "No",
      };
}

const BASE_TIERS: Tier[] = ["guest", "member", "pro"];
const CHECKOUT = "/me/pro/";

// Giá đã có sẵn trong HTML (initial, server lấy từ API, làm mới 5 phút một lần); trình duyệt chỉ hỏi lại để số suất ưu đãi
// còn lại là số mới nhất. Server không lấy được giá (initial null) thì trình duyệt tải như cũ; lỗi thì giữ giá đang có.
function usePlans(locale: Locale, initial: ProPlan[] | null) {
  const [plans, setPlans] = useState<ProPlan[] | null>(initial);
  useEffect(() => {
    let isCancelled = false;
    api<{ plans: ProPlan[] }>(`/pro/plans?locale=${locale}`)
      .then((value) => !isCancelled && setPlans(value.plans))
      .catch(() => !isCancelled && setPlans((previous) => previous ?? []));
    return () => {
      isCancelled = true;
    };
  }, [locale]);
  return plans;
}

// Nút cuối thẻ. Khách: "Tạo tài khoản" (Thành viên) là nút chính, Pro là nút phụ, Khách thì "Đọc thử".
// Đã đăng nhập: không còn nút tạo tài khoản hay đọc thử; gói đang dùng là nút xám "Đang dùng"; thành viên thấy Pro là nút chính.
function TierAction({ tier, isGuest, isCurrent, href, cta, using }: { tier: Tier; isGuest: boolean; isCurrent: boolean; href: string; cta: string; using: string }) {
  if (isCurrent && tier !== "guest") {
    return (
      <div className="mt-auto pt-6">
        <Button variant="outline" className="w-full" disabled>
          {using}
        </Button>
      </div>
    );
  }
  if (!isGuest && tier !== "pro" && tier !== "max") return null;
  const isPrimary = isGuest ? tier === "member" : tier === "pro";
  return (
    <div className="mt-auto pt-6">
      <Button asChild variant={isPrimary ? "default" : "outline"} className="w-full">
        <Link href={href} prefetch={false}>
          {cta}
        </Link>
      </Button>
    </div>
  );
}

function CellValue({ value, yes, no }: { value: Cell; yes: string; no: string }) {
  if (value === true) return <Check className="mx-auto size-4 text-primary" aria-label={yes} />;
  if (value === false) return <Minus className="mx-auto size-4 text-muted-foreground/60" aria-label={no} />;
  return <span className="text-ui text-foreground">{value}</span>;
}

// Thứ tự thẻ trên điện thoại (một cột): Thành viên (tạo tài khoản) và Pro trước, Khách cuối, để Pro không nằm dưới thanh tab.
const MOBILE_ORDER: Record<Tier, string> = { member: "max-md:order-1", pro: "max-md:order-2", max: "max-md:order-3", guest: "max-md:order-4" };

export function PlansCompare({ locale, free, pro, initialPlans }: { locale: Locale; free: number; pro: number; initialPlans: ProPlan[] | null }) {
  const t = strings(locale, free, pro);
  const shared = proStrings(locale);
  const community = communityStrings(locale);
  const policy = [shared.noRenewal, community.proPerk];
  const { user, isLoading } = useCurrentUser();
  const plans = usePlans(locale, initialPlans);
  const current: Tier | null = isLoading ? null : !user ? "guest" : isProUser(user) ? "pro" : "member";
  // Lúc chưa biết là ai (cả HTML từ server) coi như khách: nút chính là "Tạo tài khoản".
  const isGuest = !user;
  const all = plans ? [...plans].sort(planOrder) : [];
  const sorted = proPlansOnly(all);
  const maxPlans = maxPlansOnly(all);
  const hasMax = maxPlans.length > 0;
  const TIERS: Tier[] = hasMax ? [...BASE_TIERS, "max"] : BASE_TIERS;
  // Không có Max: bảng ba cột như cũ. Có Max: mọi dòng cũ Max giống Pro, thêm nhóm "Thực chiến".
  const groups = hasMax ? [...t.groups.map((group) => ({ ...group, rows: group.rows.map((row) => ({ ...row, cells: [...row.cells, row.cells[2]] })) })), t.maxGroup] : t.groups;
  const hasLifetime = sorted.some((plan) => plan.lifetime);
  // Giá in to: gói "Phổ biến nhất" khi đang bán, không thì gói rẻ nhất.
  const featured = sorted.find((plan) => plan.code === POPULAR_PLAN) ?? (plans?.length ? cheapestPlan(plans) : null);
  const href: Record<Tier, string> = {
    guest: localePath(locale, "/interview/"),
    member: `${localePath(locale, "/signup/")}?next=${encodeURIComponent(localePath(locale, "/interview/"))}`,
    pro: localePath(locale, CHECKOUT),
    max: `${localePath(locale, CHECKOUT)}?plan=${maxPlans[0]?.code ?? ""}`,
  };

  return (
    <div className="mt-8 grid min-w-0 grid-cols-1 gap-12">
      <ul className={cn("grid gap-4 md:grid-cols-3", hasMax && "md:grid-cols-2 xl:grid-cols-4")}>
        {TIERS.map((tier) => {
          const info = t.tiers[tier];
          const isPro = tier === "pro" || tier === "max";
          const isCurrent = tier === current;
          const tierPlans = tier === "max" ? maxPlans : sorted;
          return (
            <li key={tier} className={cn("relative flex flex-col border bg-card p-6", MOBILE_ORDER[tier], isPro ? "border-primary ring-1 ring-primary" : "border-border", tier === "max" && "bg-primary/5")}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-item text-foreground">{info.name}</h2>
                {tier === "max" && !isCurrent && <span className="bg-primary px-2 py-0.5 text-meta font-semibold text-primary-foreground">{maxStrings(locale).badge}</span>}
                {isCurrent && <span className="bg-muted px-2 py-0.5 text-meta font-semibold text-foreground">{t.current}</span>}
              </div>
              <div className="mt-4 min-h-16">
                {isPro ? (
                  plans === null ? (
                    <span className="text-ui text-muted-foreground">{t.loadingPrice}</span>
                  ) : (
                    <div className="grid gap-3">
                      {tierPlans.map((plan) => {
                        const note = planNote(plan, planPrice(plan).price, locale);
                        return (
                          <div key={plan.code}>
                            <div className="flex items-start justify-between gap-2">
                              <PriceTag locale={locale} plan={plan} className={cn("block", plan === featured ? "text-subhead" : "text-ui")} />
                              {note.popular && <PopularBadge locale={locale} className="mt-0.5 shrink-0" />}
                            </div>
                            <PlanNoteLines lines={note.lines} />
                          </div>
                        );
                      })}
                    </div>
                  )
                ) : (
                  <span className="text-subhead font-bold text-foreground">{"price" in info ? info.price : ""}</span>
                )}
                <p className={cn("text-meta text-muted-foreground", isPro ? "mt-3" : "mt-1")}>{info.note}</p>
              </div>
              {isPro && (
                <ul className="mt-4 grid gap-1.5 text-meta text-muted-foreground">
                  {policy.map((line) => (
                    <li key={line} className="flex gap-2">
                      <Check className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-4 text-desc text-muted-foreground">{info.body}</p>
              <TierAction tier={tier} isGuest={isGuest} isCurrent={isCurrent} href={href[tier]} cta={info.cta} using={t.using} />
            </li>
          );
        })}
      </ul>

      <section aria-labelledby="compare-title" className="min-w-0">
        <h2 id="compare-title" className="text-subhead text-foreground">
          {t.tableTitle}
        </h2>
        {/* Dưới 640px: mỗi quyền lợi một khối, ba gói xếp thành ba dòng nhỏ, không có cột nào bị đẩy ra ngoài màn hình. */}
        <div className="mt-4 border border-border bg-card sm:hidden">
          {groups.map((group) => (
            <section key={group.title} aria-label={group.title}>
              <h3 className="border-b border-border bg-muted/50 px-4 py-2 text-meta font-semibold tracking-wide text-muted-foreground uppercase">{group.title}</h3>
              <ul>
                {group.rows.map((row) => (
                  <li key={row.label} className="border-b border-border px-4 py-3">
                    <p className="text-ui text-foreground">{row.label}</p>
                    <dl className={cn("mt-2 grid grid-cols-3 gap-2 text-center", hasMax && "grid-cols-4")}>
                      {row.cells.map((cell, index) => (
                        <div key={TIERS[index]} className={cn("px-1 py-1.5", index >= 2 && "bg-primary/5")}>
                          <dt className={cn("text-meta font-semibold", index >= 2 ? "text-primary" : "text-muted-foreground")}>{TIERS[index] === "max" ? maxStrings(locale).badge : t.tiers[TIERS[index]].name}</dt>
                          <dd className="mt-1 [&>span]:text-meta">
                            <CellValue value={cell} yes={t.yes} no={t.no} />
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <div className="mt-4 overflow-x-auto border border-border bg-card max-sm:hidden">
          <table className="w-full min-w-[36rem] border-collapse text-left">
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="px-4 py-3 text-label text-muted-foreground">
                  {t.feature}
                </th>
                {TIERS.map((tier) => (
                  <th key={tier} scope="col" className={cn("px-4 py-3 text-center text-ui font-semibold", hasMax ? "w-[18%]" : "w-[22%]", tier === "pro" || tier === "max" ? "bg-primary/5 text-primary" : "text-foreground")}>
                    {t.tiers[tier].name}
                  </th>
                ))}
              </tr>
            </thead>
            {groups.map((group) => (
              <tbody key={group.title}>
                <tr className="border-b border-border bg-muted/50">
                  <th scope="colgroup" colSpan={TIERS.length + 1} className="px-4 py-2 text-meta font-semibold tracking-wide text-muted-foreground uppercase">
                    {group.title}
                  </th>
                </tr>
                {group.rows.map((row) => (
                  <tr key={row.label} className="border-b border-border last:border-b-0">
                    <th scope="row" className="px-4 py-3 text-ui font-normal text-foreground">
                      {row.label}
                    </th>
                    {row.cells.map((cell, index) => (
                      <td key={TIERS[index]} className={cn("px-4 py-3 text-center", index >= 2 && "bg-primary/5")}>
                        <CellValue value={cell} yes={t.yes} no={t.no} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
        {hasLifetime && (
          <dl className="mt-4 border-l-2 border-primary pl-3">
            <dt className="text-ui font-semibold text-foreground">{t.lifetimeQ}</dt>
            <dd className="mt-0.5 text-ui text-muted-foreground">{t.lifetimeA}</dd>
          </dl>
        )}
        {hasMax && (
          <dl className="mt-4 border-l-2 border-primary pl-3">
            <dt className="text-ui font-semibold text-foreground">{t.maxQ}</dt>
            <dd className="mt-0.5 text-ui text-muted-foreground">{t.maxA}</dd>
          </dl>
        )}
        <p className="mt-4 text-ui text-muted-foreground">
          {t.request}{" "}
          <Link href={`${localePath(locale, CHECKOUT)}#pro-request`} prefetch={false} className="font-semibold text-primary underline-offset-4 hover:underline">
            {t.requestAction}
          </Link>
        </p>
        <p className="mt-2 text-ui text-muted-foreground">
          {community.proInvite}{" "}
          <CommunityLink surface="pro" newTabLabel={community.newTab} className="font-semibold text-primary underline-offset-4 hover:underline">
            {community.join}
          </CommunityLink>
        </p>
      </section>
    </div>
  );
}
