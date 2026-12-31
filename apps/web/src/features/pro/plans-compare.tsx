"use client";

import { Check, ChevronRight, Minus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { PageStage, StageBody, StagePage, StageTitle } from "@/components/page-stage";
import { Button } from "@/components/ui/button";
import { api } from "@/features/api/client";
import { ownedLine, ownedPlan, ownedStrings, type OwnedPlan } from "./owned-plan";
import { useProStatus } from "./use-pro-status";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import { communityStrings } from "@/features/community/community";
import { CommunityLink } from "@/features/community/community-link";
import { isTechArt, TechMark } from "@/features/interview/tech-logo";
import { TopicArt, type TopicArtId } from "@/features/interview/topic-art";
import type { CoverId } from "@/features/notebook/notebook-cover";
import { exerciseTabHref } from "@/features/practice/exercise-tabs";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { LESSON_COUNTS } from "@shared/data/learn";
import { parseDeals, runningDeals, withDeals, type AutoDeal, type DealPlan } from "./auto-deal";
import { cartHref } from "@/features/cart/href";
import { bannerAudienceOf } from "@/features/banner/banner";
import { offerDeal, offerFor, type BannerOffer } from "./banner-offer";
import { paidThisWeekLine } from "./checkout-hints";
import { AI_ANSWERS_PER_DAY } from "./limits";
import { fromPerMonth } from "./plan-note";
import type { PlanArtId } from "./plan-art";
import { TRACE_FREE_PER_DAY } from "@/features/trace/limits";
import { courseIncludedLine, includesCourse } from "./course-offer";
import { PlanOpens, type BoardTile } from "./plan-board";
import { policyPath } from "./policy";
import { proStrings } from "./strings";
import { timedPromoUntil } from "./deal";
import { DealCountdown, PlanChangeNote } from "./deal-countdown";
import { discountLine, formatDeadline, maxPlansOnly } from "./max";
import { TIER_COVERS, type Tier } from "./tier-covers";
import { DEFAULT_TRIAL_PER_DAY } from "./upsell";
import { proofItems, trustStrings, WEEK_PLAN } from "./trust";
import type { VoucherQuote } from "./voucher";
import { effectivePrice, formatThousands, formatVnd, isDayPlan, planOrder, proPlansOnly, type ProPlan, type SiteProof } from "./types";
import "@/features/notebook/notebook.css";
import "./plans.css";

// Trang /pro (làm lại 28/12/2026): trước đó cùng một lời mời nói ba lần (giá to ở đầu, chín ô quyền lợi, ba thẻ gói) và nút nổi nhất
// lại nằm ở gói Miễn phí. Giờ mỗi gói nói một lần trong thẻ của nó: giá, nút, các gói theo thời gian (bấm vào là mua gói đó), rồi ba
// thứ gói mở ra. Pro và Pro Max đứng cạnh nhau, Miễn phí là một dải bên dưới. Bảng so sánh dưới cùng cho ai muốn soi từng dòng.
// Công khai và lập chỉ mục. Giá lấy từ GET /api/pro/plans; "Gói hiện tại" theo useCurrentUser.

type Cell = boolean | string;
// tile: dòng này cũng hiện bằng hình trong thẻ của gói mở trọn nó (gói, hình, nơi tới).
type Row = { label: string; hint?: string; cells: Cell[]; tile?: { from: Tier; art: PlanArtId; path: string } };
// maxOnly: nhóm chỉ Pro Max có (Thực chiến), vẽ dòng tiêu đề khác các nhóm còn lại.
type Group = { title: string; rows: Row[]; maxOnly?: boolean };

// Số bài Max mở thêm, đếm từ nội dung API đang phục vụ (apps/api/src/main/resources/review-pr, incident-labs);
// plans-compare.test.ts đếm lại thư mục để số trên thẻ không lệch khi thêm bài.
export const MAX_CONTENT = { reviewPr: 30, incidentLabs: 5 } as const;
const AI = AI_ANSWERS_PER_DAY;
// Giới hạn mỗi ngày của Pro và Max (mặc định PRO_DAILY_LIMIT, CODE_RUNS_PER_DAY của API; test đối chiếu application.yml).
export const DAILY_LIMITS = { proAnswers: 60, codeRuns: 200 } as const;
const DL = DAILY_LIMITS;
// Lượt thử mỗi ngày của tài khoản miễn phí (app.pro.trial.* của API).
const TRIAL = DEFAULT_TRIAL_PER_DAY;
const MC = MAX_CONTENT;
const LC = LESSON_COUNTS;

// max: số câu chỉ có ở Pro Max (access max, 21/12/2026); pro chỉ đếm câu Pro thường mở được.
const TILES = {
  freeQuestions: { from: "free", art: "cards", path: "/interview/" },
  roadmap: { from: "free", art: "route", path: "/roadmap/" },
  sql: { from: "free", art: "sql", path: "/practice/" },
  deep: { from: "pro", art: "deep", path: "/interview/" },
  mock: { from: "pro", art: "mock", path: "/interview/mock/" },
  code: { from: "pro", art: "run", path: "/practice/" },
  senior: { from: "max", art: "senior", path: "/interview/" },
  reviewPr: { from: "max", art: "diff", path: "review-pr" },
  incident: { from: "max", art: "incident", path: "incident-labs" },
} as const satisfies Record<string, NonNullable<Row["tile"]>>;
const TILE_ORDER = Object.values(TILES) as NonNullable<Row["tile"]>[];

function strings(locale: Locale, free: number, pro: number, max: number) {
  return locale === "vi"
    ? {
        tiers: {
          free: { name: "Miễn phí", tagline: "Đăng ký bằng Google hoặc email, có lưu tiến độ và lịch ôn", cta: "Tạo tài khoản" },
          pro: { name: "Pro", tagline: "Ôn câu hỏi và bài tập để đi phỏng vấn", cta: "Mở khoá Pro", opens: "Gồm toàn bộ phần miễn phí, thêm:" },
          max: { name: "Pro Max", tagline: "Tự làm một dự án thật, tập review code và xử lý sự cố", cta: "Chọn Pro Max", opens: "Gồm toàn bộ gói Pro, thêm:" },
        },
        tryGuest: "Đọc thử không cần tài khoản",
        from: "từ",
        perMonth: "/tháng",
        onTop: "Đang có Pro thì Pro tạm dừng, chạy tiếp đủ ngày khi Max hết.",
        plansLabel: (name: string) => `Các gói ${name}`,
        lifetimeShort: "Trọn đời",
        maxAi: `Phỏng vấn thử được AI chấm ${AI.max} câu mỗi ngày, Pro là ${AI.pro} câu.`,
        maxOnly: "Mở đủ ở Pro Max",
        // Nhóm quyền lợi riêng của Max, đứng đầu bảng (29/12/2026: chưa ai mua Max, người mua hỏi "pro khác gì với max").
        maxGroup: {
          title: "Pro Max khác Pro ở đâu",
          maxOnly: true,
          rows: [
            { label: "Khoá học thực chiến", hint: "Khoá làm ví điện tử với Spring Boot, PostgreSQL và AWS; khoá ra sau cũng nằm trong gói", cells: ["Mua riêng", "Mua riêng", "Có trong mọi gói Max"] },
            ...(max > 0 ? [{ label: "Câu hỏi thực chiến senior", tile: TILES.senior, hint: "Sự cố production, hệ thống phân tán, hiệu năng", cells: [false, false, `${max} câu`] }] : []),
            { label: "Review PR", tile: TILES.reviewPr, hint: "Tìm lỗi trong PR do AI viết", cells: ["1 bài thử", "3 bài thử", `Cả ${MC.reviewPr} bài`] },
            { label: "Lab xử lý sự cố", tile: TILES.incident, hint: "Sự cố production giả lập", cells: ["1 bài thử", "3 bài thử", `Cả ${MC.incidentLabs} lab`] },
            { label: "Huy hiệu kỹ năng", hint: "Hiện trên hồ sơ", cells: [false, false, true] },
          ],
        } satisfies Group,
        maxQ: "Đang có Pro mà mua Max thì sao?",
        maxA: "Pro còn lại (mua, trong combo hay được tặng) tạm dừng khi Max chạy, Max hết thì chạy tiếp đủ số ngày. Tiền Pro không trừ vào giá Max. Có Pro trọn đời: giữ nguyên và được giảm 20% giá Max.",
        current: "Gói hiện tại",
        using: "Đang dùng",
        loadingPrice: "Đang tải giá…",
        tableTitle: "So sánh quyền lợi từng gói",
        feature: "Quyền lợi",
        groups: [
          {
            title: "Phỏng vấn",
            rows: [
              { label: `${free} câu miễn phí`, tile: TILES.freeQuestions, cells: ["Đáp án đầy đủ", "Đáp án đầy đủ"] },
              { label: `${pro} câu chuyên sâu`, tile: TILES.deep, hint: "Vài câu khó nhất không mở bằng lượt thử", cells: [`Thử ${TRIAL.answers} câu/ngày`, `Tới ${DL.proAnswers} câu/ngày`] },
              { label: "Trắc nghiệm", cells: ["Câu miễn phí", "Cả câu Pro", ...(max > 0 ? ["Cả câu Pro và Max"] : [])] },
              { label: "Lướt nhanh thẻ chốt", cells: [true, true] },
              { label: "Ôn lại theo lịch", hint: "Lặp lại ngắt quãng", cells: ["Câu miễn phí", "Cả câu Pro", ...(max > 0 ? ["Cả câu Pro và Max"] : [])] },
              { label: "Phỏng vấn thử", tile: TILES.mock, hint: "Bấm giờ, tự chấm", cells: [`${TRIAL.mock} buổi/ngày`, true] },
            ],
          },
          {
            title: "Học và luyện",
            rows: [
              { label: "Bài viết", hint: "Vài bài khó nhất không mở bằng lượt đọc thử", cells: [`Bài miễn phí, thử ${TRIAL.posts} bài Pro/ngày`, "Cả bài Pro"] },
              { label: "Từ vựng", cells: [true, true] },
              { label: "Lộ trình từ số 0", tile: TILES.roadmap, hint: `${LC.total} bài, từ Java cơ bản tới lúc deploy được API`, cells: [`${LC.free} bài, lượt thử chung với bài viết`, `Cả ${LC.total} bài`] },
              { label: "Mô phỏng", cells: [true, true] },
              { label: "Bài tập SQL", tile: TILES.sql, hint: "Ai cũng chạy được SQL trên dữ liệu mẫu", cells: ["Chấm bài miễn phí", "Chấm cả bài Pro, có lời giải"] },
              { label: "Chạy code, chấm tự động", tile: TILES.code, hint: "Kèm lời giải", cells: [`Thử ${TRIAL.code} bài/ngày`, `${DL.codeRuns} lượt/ngày`] },
              { label: "Chạy từng dòng code của bạn", hint: "Xem biến và object đổi qua từng bước", cells: [`${TRACE_FREE_PER_DAY} lượt/ngày`, "Không giới hạn riêng"] },
              { label: "Lab AWS gõ lệnh thật", hint: "Chấm trên máy AWS giả lập riêng", cells: ["Bài đầu", "Mọi bài"] },
              { label: "Kiểm tra trình độ", hint: "20 câu, cho biết phần nào còn yếu", cells: ["Phần yếu nhất", "Điểm từng chủ đề"] },
              { label: "Lộ trình ôn cấp tốc", hint: "Theo ngày phỏng vấn của bạn", cells: [true, true] },
              { label: "Đấu nhanh 1v1", cells: [true, true] },
              { label: "Sổ tay lý thuyết", hint: "Mua riêng từng cuốn, dùng trọn đời", cells: ["Mua riêng", "Mua riêng"] },
            ],
          },
          {
            title: "Có AI hỗ trợ",
            rows: [
              { label: "Phỏng vấn thử có AI chấm", hint: "Chấm điểm, chỉ ý còn thiếu; hỏi xoáy thêm cần Pro", cells: [`${AI.free} câu/ngày`, `${AI.pro} câu/ngày`, `${AI.max} câu/ngày`] },
              { label: "Hỏi Otto", hint: "Hỏi đáp dựa trên đáp án của SteelReed", cells: ["5 tin/ngày", "30 tin/ngày", "100 tin/ngày"] },
              { label: "Thẻ khoe điểm", hint: "Ảnh kết quả để đăng Threads, Facebook", cells: [true, true, true] },
            ],
          },
          {
            title: "Tài khoản",
            rows: [
              { label: "Lưu tiến độ, câu đã lưu", cells: [true, true] },
              { label: "Xếp hạng, hồ sơ công khai", cells: [true, true] },
            ],
          },
        ] satisfies Group[],
        // Câu hỏi về gói trọn đời: nói thật, không hứa gì hơn việc site còn chạy.
        lifetimeQ: "Pro trọn đời kéo dài bao lâu?",
        lifetimeA: "Trả một lần, dùng suốt thời gian SteelReed còn hoạt động. Không gia hạn, không thu thêm.",
        policyQ: "Gia hạn, nâng cấp, mã giảm giá, hoàn tiền thế nào?",
        policyA: "Tóm gọn trong một trang, kèm ví dụ tính sẵn.",
        policyLink: "Xem chính sách gói & nâng cấp",
        request: "Đang tìm việc, chưa tiện trả phí?",
        requestAction: "Xin dùng thử Pro 1 ngày",
        yes: "Có",
        no: "Không",
        samples: "Ví dụ câu hỏi trong gói Pro",
        separate: "Sổ tay và khoá học bán riêng",
        faqTitle: "Câu hỏi về gói và thanh toán",
        more: (n: number) => `Xem cả ${n} câu`,
      }
    : {
        tiers: {
          free: { name: "Free", tagline: "Sign up with Google or email, with saved progress and a review schedule", cta: "Create an account" },
          pro: { name: "Pro", tagline: "Questions and exercises to get ready for an interview", cta: "Unlock Pro", opens: "Everything free, plus:" },
          max: { name: "Pro Max", tagline: "Build a real project, practise code review and handling incidents", cta: "Choose Pro Max", opens: "Everything in Pro, plus:" },
        },
        tryGuest: "Try it without an account",
        from: "from",
        perMonth: "/month",
        onTop: "Any Pro you have pauses and resumes with the same days left when Max ends.",
        plansLabel: (name: string) => `${name} plans`,
        lifetimeShort: "Lifetime",
        maxAi: `AI grades ${AI.max} mock interview answers a day, against ${AI.pro} on Pro.`,
        maxOnly: "Full access in Pro Max",
        maxGroup: {
          title: "What Pro Max adds to Pro",
          maxOnly: true,
          rows: [
            { label: "Hands-on courses", hint: "Build an e-wallet with Spring Boot, PostgreSQL and AWS; later courses are included too", cells: ["Sold separately", "Sold separately", "In every Max plan"] },
            ...(max > 0 ? [{ label: "Hands-on senior questions", tile: TILES.senior, hint: "Production incidents, distributed systems, performance", cells: [false, false, `${max} questions`] }] : []),
            { label: "Review PR", tile: TILES.reviewPr, hint: "Find bugs in AI-written PRs", cells: ["1 trial", "3 trials", `All ${MC.reviewPr}`] },
            { label: "Incident labs", tile: TILES.incident, hint: "Simulated production incidents", cells: ["1 trial", "3 trials", `All ${MC.incidentLabs}`] },
            { label: "Skill badges", hint: "Shown on your profile", cells: [false, false, true] },
          ],
        } satisfies Group,
        maxQ: "I already have Pro. What happens if I buy Max?",
        maxA: "The Pro you have left (bought, part of a combo or gifted) pauses while Max runs and resumes with the same number of days when Max ends. It does not lower the Max price. Lifetime Pro stays as it is and gets 20% off Max.",
        current: "Your plan",
        using: "Current plan",
        loadingPrice: "Loading price…",
        tableTitle: "What each plan includes",
        feature: "Feature",
        groups: [
          {
            title: "Interview",
            rows: [
              { label: `${free} free questions`, tile: TILES.freeQuestions, cells: ["Full answer", "Full answer"] },
              { label: `${pro} in-depth questions`, tile: TILES.deep, hint: "Trials do not open a few of the hardest", cells: [`Try ${TRIAL.answers} a day`, `Up to ${DL.proAnswers} a day`] },
              { label: "Quiz", cells: ["Free questions", "Pro questions too", ...(max > 0 ? ["Pro and Max questions too"] : [])] },
              { label: "Skim key cards", cells: [true, true] },
              { label: "Scheduled review", hint: "Spaced repetition", cells: ["Free questions", "Pro questions too", ...(max > 0 ? ["Pro and Max questions too"] : [])] },
              { label: "Mock interview", tile: TILES.mock, hint: "Timed, self-graded", cells: [`${TRIAL.mock} a day`, true] },
            ],
          },
          {
            title: "Learn and practise",
            rows: [
              { label: "Posts", hint: "Trial reads do not open a few of the hardest", cells: [`Free posts, try ${TRIAL.posts} Pro posts a day`, "Pro posts too"] },
              { label: "Vocabulary", cells: [true, true] },
              { label: "Roadmap from zero", tile: TILES.roadmap, hint: `${LC.total} lessons, from Java basics to a deployed API`, cells: [`${LC.free} lessons, trials shared with posts`, `All ${LC.total} lessons`] },
              { label: "Simulations", cells: [true, true] },
              { label: "SQL exercises", tile: TILES.sql, hint: "Everyone can run SQL on the sample data", cells: ["Free ones graded", "Pro ones graded too, with solutions"] },
              { label: "Run code, auto-grading", tile: TILES.code, hint: "With solutions", cells: [`Try ${TRIAL.code} exercises a day`, `${DL.codeRuns} runs a day`] },
              { label: "Step through your own code", hint: "Watch variables and objects change step by step", cells: [`${TRACE_FREE_PER_DAY} runs a day`, "No limit of its own"] },
              { label: "Hands-on AWS labs", hint: "Graded on your own emulated AWS", cells: ["First lab", "Every lab"] },
              { label: "Level test", hint: "20 questions, find your gaps", cells: ["Weakest topic", "Score per topic"] },
              { label: "Crash study plan", hint: "Built around your interview date", cells: [true, true] },
              { label: "1v1 quiz duel", cells: [true, true] },
              { label: "Theory notebooks", hint: "Bought one by one, yours for good", cells: ["Sold separately", "Sold separately"] },
            ],
          },
          {
            title: "With AI",
            rows: [
              { label: "AI-graded mock interview", hint: "Score and missing points; follow-ups need Pro", cells: [`${AI.free} answers/day`, `${AI.pro} answers/day`, `${AI.max} answers/day`] },
              { label: "Ask Otto", hint: "Answers grounded in SteelReed's reference answers", cells: ["5 messages/day", "30 messages/day", "100 messages/day"] },
              { label: "Result cards", hint: "Shareable image for Threads, Facebook", cells: [true, true, true] },
            ],
          },
          {
            title: "Account",
            rows: [
              { label: "Saved progress, bookmarks", cells: [true, true] },
              { label: "Leaderboard, public profile", cells: [true, true] },
            ],
          },
        ] satisfies Group[],
        lifetimeQ: "How long does Lifetime Pro last?",
        lifetimeA: "Pay once and use it for as long as SteelReed runs. No renewals, no extra charges.",
        policyQ: "How do renewals, upgrades, discount codes and refunds work?",
        policyA: "All on one short page, with worked examples.",
        policyLink: "See the plan & upgrade policy",
        request: "Job hunting and can't pay right now?",
        requestAction: "Ask for a 1-day Pro trial",
        yes: "Yes",
        no: "No",
        samples: "Example questions in Pro",
        separate: "Notebooks and course, sold separately",
        faqTitle: "Questions about plans and payment",
        more: (n: number) => `See all ${n} questions`,
      };
}

const CHECKOUT = "/me/pro/";

// Giá đã có sẵn trong HTML (initial, server lấy từ API, làm mới 5 phút một lần); trình duyệt chỉ hỏi lại để số suất ưu đãi
// còn lại là số mới nhất. Server không lấy được giá (initial null) thì trình duyệt tải như cũ; lỗi thì giữ giá đang có.
// deals: giá server tự áp khi tạo đơn (features/pro/auto-deal.ts), gộp vào gói; hết giờ thì tự biến mất dù trang đang mở.
// paidThisWeek: số người đã trả Pro 7 ngày qua (API, null khi dưới 3); chỉ có sau lần hỏi của trình duyệt.
function usePlans(locale: Locale, initial: ProPlan[] | null, initialDeals: AutoDeal[], coded: AutoDeal | null) {
  const [plans, setPlans] = useState<ProPlan[] | null>(initial);
  const [deals, setDeals] = useState<AutoDeal[]>(initialDeals);
  const [paidThisWeek, setPaidThisWeek] = useState<number | null>(null);
  useEffect(() => {
    let isCancelled = false;
    api<{ plans: ProPlan[]; deals?: unknown; paidThisWeek?: number | null }>(`/pro/plans?locale=${locale}`)
      .then((value) => {
        if (isCancelled) return;
        setPlans(value.plans);
        setDeals(parseDeals(value.deals));
        setPaidThisWeek(value.paidThisWeek ?? null);
      })
      .catch(() => !isCancelled && setPlans((previous) => previous ?? []));
    return () => {
      isCancelled = true;
    };
  }, [locale]);
  // HTML có thể cũ vài phút: bỏ ưu đãi đã hết ngay khi trang chạy, rồi hẹn giờ cho lúc ưu đãi gần nhất kết thúc.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const drop = () => {
      const now = Date.now();
      const running = runningDeals(deals, now);
      if (running.length < deals.length) return setDeals(running);
      const next = Math.min(...running.flatMap((deal) => (deal.endsAt ? [Date.parse(deal.endsAt) - now] : [])));
      if (Number.isFinite(next)) timer = setTimeout(drop, Math.min(next, 86_400_000));
    };
    drop();
    return () => clearTimeout(timer);
  }, [deals]);
  return { plans: plans && withDeals(plans, coded ? [...deals, coded] : deals), paidThisWeek };
}

// Ưu đãi theo mã của banner dành cho đúng người xem này: hỏi API một lần để có giá thật. Mã hết lượt, hết hạn hay API lỗi: giữ giá thường.
function useCodedDeal(locale: Locale, offers: BannerOffer[], audience: ReturnType<typeof bannerAudienceOf> | null) {
  const [deal, setDeal] = useState<AutoDeal | null>(null);
  useEffect(() => {
    const now = Date.now();
    const offer = audience && audience !== "GUEST" ? offerFor(offers, audience, now) : null;
    if (!offer) return;
    let isCancelled = false;
    api<VoucherQuote>(`/pro/vouchers/${offer.code}?locale=${locale}`)
      .then((quote) => !isCancelled && setDeal(offerDeal(offer, quote)))
      .catch(() => {});
    const timer = offer.endsAt ? setTimeout(() => setDeal(null), Math.min(Date.parse(offer.endsAt) - now, 86_400_000)) : undefined;
    return () => {
      isCancelled = true;
      clearTimeout(timer);
      setDeal(null);
    };
  }, [locale, offers, audience]);
  return deal;
}

// Các cột của bảng: Miễn phí, Pro, rồi Max khi có. Dòng cũ thì Max giống Pro; nhóm chỉ Max có đứng đầu, và chỉ hiện khi có Max.
// Dòng ghi đủ 3 ô (Miễn phí, Pro, Max) thì giữ nguyên khi có Max, bỏ ô Max khi không có (vd hạn mức AI mỗi ngày).
export function compareGroups(groups: Group[], maxGroup: Group, hasMax: boolean): Group[] {
  if (!hasMax) return groups.map((group) => ({ ...group, rows: group.rows.map((row) => ({ ...row, cells: row.cells.slice(0, 2) })) }));
  return [maxGroup, ...groups.map((group) => ({ ...group, rows: group.rows.map((row) => ({ ...row, cells: row.cells.length >= 3 ? row.cells : [...row.cells, row.cells[1]] })) }))];
}

function CellValue({ value, yes, no }: { value: Cell; yes: string; no: string }) {
  if (value === true) return <Check className="mx-auto size-4 text-primary" aria-label={yes} />;
  if (value === false) return <Minus className="mx-auto size-4 text-muted-foreground/60" aria-label={no} />;
  return <span className="text-meta text-foreground sm:text-ui">{value}</span>;
}

// Nhãn ngắn của một gói trong thẻ tầng: "3 tháng", "7 ngày", "Trọn đời" (tên tầng đã ở đầu thẻ).
function lengthLabel(locale: Locale, plan: ProPlan, lifetime: string) {
  const text = proStrings(locale);
  if (plan.lifetime) return lifetime;
  return isDayPlan(plan) ? text.perDays(plan.days!) : text.perMonths(plan.months);
}

// Giá in to và một dòng ưu đãi (nếu có, lấy ưu đãi thật đầu tiên): không lặp lại ở từng gói. Giá tự áp (deal) thì ghi ngay ở dòng gói.
function Headline({ locale, plans, from, perMonth }: { locale: Locale; plans: DealPlan[]; from: string; perMonth: string }) {
  const text = proStrings(locale);
  const monthly = fromPerMonth(plans);
  const cheapest = [...plans].sort((a, b) => effectivePrice(a).price - effectivePrice(b).price)[0];
  const promo = plans.map((plan) => ({ plan, price: effectivePrice(plan) })).find((item) => item.price.isPromo && !item.plan.deal);
  const maxDeal = plans.find((plan) => plan.maxDiscount && effectivePrice(plan).price === plan.maxDiscount.priceVnd);
  return (
    <div>
      <p className="flex flex-wrap items-baseline gap-x-1.5">
        <span className="text-ui text-muted-foreground">{from}</span>
        <span className="pp-price">{formatVnd(monthly ?? effectivePrice(cheapest).price)}</span>
        {monthly !== null && <span className="text-ui text-muted-foreground">{perMonth}</span>}
      </p>
      {promo ? (
        <p className="mt-1 text-meta font-semibold text-primary">
          {timedPromoUntil(promo.plan) ? (
            <>
              {text.dealEndsIn} <DealCountdown until={timedPromoUntil(promo.plan)!} locale={locale} />
            </>
          ) : (
            text.promo(promo.price.remaining)
          )}
        </p>
      ) : maxDeal ? (
        <p className="mt-1 text-meta font-semibold text-primary">{discountLine(locale, maxDeal.maxDiscount)}</p>
      ) : null}
    </div>
  );
}

// Link thanh toán mở sẵn một gói, kèm mã khi giá đang ghi cần mã.
function planHref(locale: Locale, plan: DealPlan) {
  return cartHref(locale, plan.code, plan.deal?.code);
}

// Gói Max mà nút của cột Max mở: gói đang có ưu đãi (tự áp hay theo mã), không thì gói 3 tháng, không nữa thì gói đầu tiên. Trước
// 24/12/2026 chỉ nhận ưu đãi theo mã, nên lúc Max 1 tháng tự giảm còn 49.000đ nút vẫn mở Max 3 tháng 249.000đ.
export function maxPlanToOpen(plans: DealPlan[]): DealPlan | undefined {
  return plans.find((plan) => plan.deal && plan.months === 3) ?? plans.find((plan) => plan.deal) ?? plans.find((plan) => plan.months === 3) ?? plans[0];
}

const dealUntil = (locale: Locale, endsAt: string) => (locale === "vi" ? `Giá ưu đãi tới ${formatDeadline(locale, endsAt)}` : `Deal price until ${formatDeadline(locale, endsAt)}`);

// Các gói của một tầng: mỗi gói một hàng, bấm vào là tới thanh toán với đúng gói đó. Gói 7 ngày (lối vào ít rủi ro) với người chưa có
// Pro có chữ "Thử trước". isLocked: đang có Pro trọn đời, không còn gì để mua thì hàng chỉ để đọc.
function PlanRows({ locale, plans, label, lifetime, tryCode, isLocked }: { locale: Locale; plans: DealPlan[]; label: string; lifetime: string; tryCode?: string | null; isLocked: boolean }) {
  const text = proStrings(locale);
  return (
    <ul aria-label={label} className="pp-rows">
      {plans.map((plan) => {
        const price = effectivePrice(plan);
        const body = (
          <>
            <span className="flex min-w-16 flex-1 flex-wrap items-baseline gap-x-2 text-ui text-foreground">
              {lengthLabel(locale, plan, lifetime)}
              {(plan.bonusMonths ?? 0) > 0 && <span className="text-meta font-semibold text-primary">{text.bonusShort(plan.bonusMonths!)}</span>}
              {plan.code === tryCode && <span className="text-meta font-semibold whitespace-nowrap text-primary">{trustStrings(locale).weekTry}</span>}
              {includesCourse(plan) && <span className="text-meta font-semibold text-pretty text-primary">{courseIncludedLine(locale)}</span>}
            </span>
            <span className="text-right tabular-nums">
              <span className="block">
                {price.price < price.regular && <s className="mr-2 text-meta text-muted-foreground">{formatVnd(price.regular)}</s>}
                <span className="text-item text-foreground">{formatVnd(price.price)}</span>
              </span>
              {plan.deal?.endsAt && (
                <span className="block text-meta font-semibold text-primary">
                  {dealUntil(locale, plan.deal.endsAt)}
                  {plan.deal.code && `, ${locale === "vi" ? "mã" : "code"} ${plan.deal.code}`}
                </span>
              )}
              <PlanChangeNote plan={plan} locale={locale} className="block text-meta text-muted-foreground" />
            </span>
          </>
        );
        return (
          <li key={plan.code}>
            {isLocked ? (
              <div className="pp-row">{body}</div>
            ) : (
              <Link href={planHref(locale, plan)} prefetch={false} className="pp-row">
                {body}
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// Một câu chuyên sâu thật (server chọn: hai câu mỗi cấp, mỗi câu một chủ đề).
export type ProSample = { title: string; level: "junior" | "mid" | "senior"; href: string; topic: string; cover: CoverId; art: TopicArtId };

const NO_OFFERS: BannerOffer[] = [];

const LEVEL_LABEL = { junior: "Junior", mid: "Middle", senior: "Senior" } as const;

export function PlansCompare({ locale, title, lead, free, pro, max = 0, initialPlans, initialDeals = [], offers = NO_OFFERS, proof: siteProof = null, samples = [], notebooks, children }: { locale: Locale; title: string; lead: string; free: number; pro: number; max?: number; initialPlans: ProPlan[] | null; initialDeals?: AutoDeal[]; offers?: BannerOffer[]; proof?: SiteProof | null; samples?: ProSample[]; notebooks?: ReactNode; children?: ReactNode }) {
  const t = strings(locale, free, pro, max);
  const shared = proStrings(locale);
  const community = communityStrings(locale);
  const { user, isLoading } = useCurrentUser();
  const { plans, paidThisWeek } = usePlans(locale, initialPlans, initialDeals, useCodedDeal(locale, offers, isLoading ? null : bannerAudienceOf(user)));
  const proof = paidThisWeekLine(paidThisWeek, locale);
  // Người đang có gói: hỏi thêm hạn của từng tầng để thẻ nói đúng "đang dùng tới…, mua thêm cộng từ…" và mở nút gia hạn.
  const { status, readAt } = useProStatus(locale, isProUser(user) && !user?.bypass);
  const owned: Partial<Record<Tier, OwnedPlan | null>> = { pro: ownedPlan(status, "PRO", readAt), max: ownedPlan(status, "MAX", readAt) };
  const current: Tier | null = isLoading || !user ? null : user.max && !user.bypass ? "max" : isProUser(user) ? "pro" : "free";
  // Có Pro bất kỳ (kể cả Pro nằm trong Max): không mời gói thử 7 ngày nữa.
  const hasPro = current === "pro" || current === "max";
  // Lúc chưa biết là ai (cả HTML từ server) coi như khách.
  const isGuest = !user;
  const all: DealPlan[] = plans ? [...plans].sort(planOrder) : [];
  const tierPlans: Record<Tier, DealPlan[]> = { free: [], pro: proPlansOnly(all), max: maxPlansOnly(all) };
  const hasMax = tierPlans.max.length > 0;
  // Giá chưa về: giữ chỗ trống cho cột thứ ba (chưa nói gì về Max) để hai cột đầu không đổi bề ngang khi giá về.
  const holdsMax = plans === null && max > 0;
  const tiers: Tier[] = hasMax ? ["free", "pro", "max"] : ["free", "pro"];
  const groups = compareGroups(t.groups, t.maxGroup, hasMax);
  const hasLifetime = tierPlans.pro.some((plan) => plan.lifetime);
  // Gói 7 ngày là lối vào ít rủi ro: nhãn "Thử trước" cho khách và người chưa có Pro (lúc chưa biết là ai cũng coi như khách),
  // dòng về nâng cấp (19k được trừ khi nâng cấp trong 7 ngày) luôn hiện vì đó là quy tắc chung.
  const weekPlan = tierPlans.pro.find((plan) => plan.code === WEEK_PLAN);
  const tryCode = weekPlan && !hasPro ? weekPlan.code : null;
  // Cả trang một nút tô đặc: Pro; người đang có Pro thì Max.
  const primary: Tier = hasPro ? "max" : "pro";
  const maxPlan = maxPlanToOpen(tierPlans.max);
  const href: Record<Tier, string> = {
    free: `${localePath(locale, "/signup/")}?next=${encodeURIComponent(localePath(locale, "/interview/"))}`,
    pro: localePath(locale, CHECKOUT),
    // Đang có ưu đãi cho một gói Max thì nút mở đúng gói đó (giá "từ" trên thẻ tính theo nó); không thì gói 3 tháng.
    max: maxPlan ? planHref(locale, maxPlan) : localePath(locale, CHECKOUT),
  };
  // Ba thứ trong thẻ của mỗi gói lấy thẳng từ các dòng của bảng so sánh (nhãn + ô), xếp theo gói mở trọn.
  const tiles: BoardTile[] = compareGroups(t.groups, t.maxGroup, hasMax || holdsMax)
    .flatMap((group) => group.rows)
    .flatMap(({ tile, label, cells }) => (tile ? [{ key: label, label, cells, from: tile.from, art: tile.art, href: tile.path.startsWith("/") ? localePath(locale, tile.path) : exerciseTabHref(locale, tile.path as "review-pr"), order: TILE_ORDER.indexOf(tile) }] : []))
    .sort((a, b) => a.order - b.order);

  // Hai gói trả tiền trước, Miễn phí sau cùng (chưa có Max thì Miễn phí đứng cạnh Pro).
  // Giá chưa về thì giữ sẵn chỗ của Max ở giữa, để dải Miễn phí không nhảy chỗ khi giá về.
  const cards: (Tier | "hold")[] = [...tiers.filter((tier) => tier !== "free"), ...(holdsMax ? (["hold"] as const) : []), "free"];
  const weekLine = !hasPro && weekPlan ? trustStrings(locale).weekTryLine(formatThousands(weekPlan.priceVnd)) : null;
  const notes: Record<Tier, string[]> = { free: [], pro: [...(weekLine ? [weekLine] : []), shared.noRenewal], max: [t.maxAi, t.onTop, shared.noRenewal] };

  return (
    <StagePage>
      <PageStage labelledBy="pro-title" className="pp-stage">
        <StageTitle id="pro-title" title={title} lead={lead} />
        {/* Số thật từ API (có sẵn trong HTML, mỗi số chỉ hiện khi từ 20 trở lên): mỗi số một phần tử, cách nhau bằng khoảng trống. */}
        {proofItems(siteProof, locale).length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-0.5 text-ui text-muted-foreground tabular-nums">
            {proofItems(siteProof, locale).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        )}
      </PageStage>
      <StageBody className="grid min-w-0 grid-cols-1 gap-12 sm:gap-16">

      {/* Khung rộng: lưới con (subgrid) để tên, giá và nút của hai gói trả tiền nằm trên cùng một hàng. */}
      <ul className="pp-cards" data-max={hasMax || holdsMax || undefined}>
        {cards.map((tier) => {
          if (tier === "hold") return <li key={tier} className="pp-card max-md:hidden" aria-hidden="true" />;
          const info = t.tiers[tier];
          const isPaid = tier !== "free";
          const isCurrent = tier === current;
          const has = owned[tier] ?? null;
          // Gói đã mua hay Pro trọn đời thì thẻ mờ đi; nút của gói đang có thành "Gia hạn" (trọn đời thì không còn gì để mua).
          const isDone = has?.state === "lifetime";
          const canRenew = has !== null && !isDone;
          const label = has?.state === "owned" ? ownedStrings(locale).renew(info.name) : has?.state === "queued" ? ownedStrings(locale).more(info.name) : info.cta;
          return (
            <li
              key={tier}
              id={tier === "max" ? "pro-max" : undefined}
              data-tier={tier}
              data-nb-book={TIER_COVERS[tier]}
              className="pp-card"
              data-owned={has?.state === "owned" || isDone || undefined}
            >
              <div className="pp-top flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="pp-name">{info.name}</h2>
                  <p className="text-ui text-pretty">{info.tagline}</p>
                </div>
                {isCurrent && <span className="shrink-0 text-meta font-semibold">{t.current}</span>}
              </div>
              <div className="pp-top">
                {!isPaid ? (
                  <p className="pp-price">0đ</p>
                ) : plans === null ? (
                  <p className="flex items-center text-ui text-muted-foreground">
                    {t.loadingPrice}
                    {/* Cao đúng bằng dòng giá sẽ thay nó. */}
                    <span className="pp-price invisible" aria-hidden="true">
                      0
                    </span>
                  </p>
                ) : tierPlans[tier].length ? (
                  <Headline locale={locale} plans={tierPlans[tier]} from={t.from} perMonth={t.perMonth} />
                ) : null}
                {/* Số người mở Pro tuần này chỉ về sau lần hỏi của trình duyệt: giữ sẵn một dòng để thẻ không cao thêm. */}
                {tier === "pro" && <p className="mt-1 h-5 truncate text-meta text-muted-foreground">{proof}</p>}
              </div>
              <div className="pp-top grid content-start gap-2">
                {isDone || (isCurrent && !canRenew) ? (
                  <Button size="lg" variant="outline" className="pp-outline w-full" disabled>
                    {t.using}
                  </Button>
                ) : tier === "free" && !isGuest ? null : (
                  <Button asChild size="lg" variant={tier === primary ? "default" : "outline"} className={cn("press w-full", tier !== primary && "pp-outline")}>
                    <Link href={href[tier]} prefetch={false}>
                      {label}
                    </Link>
                  </Button>
                )}
                {has && <p className="text-meta text-pretty text-foreground tabular-nums">{ownedLine(locale, has)}</p>}
                {/* Chỗ của link đọc thử giữ nguyên khi /api/me về, dải không co lại. */}
                {tier === "free" && (
                  <Link href={localePath(locale, "/interview/")} prefetch={false} className="inline-flex min-h-6 items-center justify-center text-ui font-semibold text-primary underline-offset-4 hover:underline">
                    {t.tryGuest}
                  </Link>
                )}
              </div>
              <div className="pp-rest">
                {/* Giá chưa về: giữ chỗ cho năm hàng để phần dưới không bị đẩy. */}
                {isPaid && (
                  <div className={cn(plans === null && "min-h-64")}>
                    {tierPlans[tier].length > 0 && <PlanRows locale={locale} plans={tierPlans[tier]} label={t.plansLabel(info.name)} lifetime={t.lifetimeShort} tryCode={tier === "pro" ? tryCode : null} isLocked={isDone} />}
                  </div>
                )}
                {"opens" in info && <h3 className="mt-6 text-ui font-semibold text-foreground">{info.opens}</h3>}
                <PlanOpens tiles={tiles} tier={tier} />
                {notes[tier].map((line) => (
                  <p key={line} className="mt-2 text-meta text-pretty text-muted-foreground first-of-type:mt-5">
                    {line}
                  </p>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      <section aria-labelledby="compare-title" className="min-w-0">
        <h2 id="compare-title" className="scroll-mt-20 text-heading text-foreground">
          {t.tableTitle}
        </h2>
        {/* Một bảng cho mọi bề rộng. Điện thoại: cột quyền lợi dính bên trái, các cột gói cuộn ngang khi không đủ chỗ. */}
        <div className="mt-4 overflow-x-auto border border-border bg-card">
          <table className="pp-table w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="sticky left-0 z-10 min-w-[7rem] border-r border-border bg-card px-3 py-3 text-label text-muted-foreground sm:w-[40%] sm:px-4">
                  {t.feature}
                </th>
                {tiers.map((tier) => (
                  <th key={tier} scope="col" data-nb-book={TIER_COVERS[tier]} className="min-w-[5rem] px-2 py-3 text-center text-ui font-semibold sm:min-w-[6.5rem] sm:px-4">
                    {t.tiers[tier].name}
                  </th>
                ))}
              </tr>
            </thead>
            {groups.map((group) => (
              <tbody key={group.title}>
                <tr className="border-b border-border bg-muted">
                  <th scope="colgroup" colSpan={tiers.length + 1} className="px-3 py-2 text-label text-muted-foreground sm:px-4">
                    {group.maxOnly ? (
                      <span className="sticky left-3 inline-flex flex-wrap items-center gap-x-2 gap-y-1 sm:left-4">
                        <span className="text-foreground">{group.title}</span>
                        <span className="font-semibold text-primary">{t.maxOnly}</span>
                      </span>
                    ) : (
                      <span className="sticky left-3 sm:left-4">{group.title}</span>
                    )}
                  </th>
                </tr>
                {group.rows.map((row) => (
                  <tr key={row.label} className="border-b border-border last:border-b-0">
                    <th scope="row" className="sticky left-0 z-10 border-r border-border bg-card px-3 py-3 font-normal wrap-anywhere sm:px-4">
                      <span className="block text-ui text-foreground">{row.label}</span>
                      {row.hint && <span className="block text-meta text-muted-foreground">{row.hint}</span>}
                    </th>
                    {row.cells.map((cell, index) => (
                      <td key={tiers[index]} className="px-2 py-3 text-center sm:px-4">
                        <CellValue value={cell} yes={t.yes} no={t.no} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      </section>
      {samples.length > 0 && (
        <section aria-labelledby="pro-samples">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <h2 id="pro-samples" className="text-heading text-foreground">
              {t.samples}
            </h2>
            <Link href={localePath(locale, "/interview/")} prefetch={false} className="inline-flex min-h-6 items-center text-ui font-semibold text-primary underline-offset-4 hover:underline">
              {t.more(free + pro + max)}
            </Link>
          </div>
          <ul className="pp-samples">
            {samples.map((item) => (
              <li key={item.href} data-nb-book={item.cover}>
                <Link href={item.href} prefetch={false} className="pp-sample">
                  <span className="pp-sample-art">{isTechArt(item.art) ? <TechMark art={item.art} className="pp-sample-logo size-7" /> : <TopicArt art={item.art} className="w-9" />}</span>
                  <span className="min-w-0">
                    <span className="pp-sample-title">{item.title}</span>
                    <span className="mt-0.5 block text-desc text-muted-foreground">{LEVEL_LABEL[item.level]}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {/* Hai thứ bán riêng, chung một mục: người xem giá biết ngay gói nào không gồm chúng. */}
      {notebooks && (
        <section aria-labelledby="pro-separate">
          <h2 id="pro-separate" className="text-heading text-foreground">
            {t.separate}
          </h2>
          <div className="mt-4 grid gap-4">{notebooks}</div>
        </section>
      )}
      <section aria-labelledby="pro-faq">
        <h2 id="pro-faq" className="text-heading text-foreground">
          {t.faqTitle}
        </h2>
        <dl className="mt-4 grid gap-x-10 gap-y-6 md:grid-cols-2 min-[75rem]:grid-cols-3">
          {hasLifetime && (
            <div>
              <dt className="text-ui font-semibold text-foreground">{t.lifetimeQ}</dt>
              <dd className="mt-0.5 text-ui text-muted-foreground">{t.lifetimeA}</dd>
            </div>
          )}
          {hasMax && (
            <div>
              <dt className="text-ui font-semibold text-foreground">{t.maxQ}</dt>
              <dd className="mt-0.5 text-ui text-muted-foreground">{t.maxA}</dd>
            </div>
          )}
          <div>
            <dt className="text-ui font-semibold text-foreground">{t.policyQ}</dt>
            <dd className="mt-0.5 text-ui text-muted-foreground">
              {t.policyA}{" "}
              <Link href={policyPath(locale)} prefetch={false} className="font-semibold text-primary underline-offset-4 hover:underline">
                {t.policyLink}
              </Link>
            </dd>
          </div>
        </dl>
        <p className="mt-6 text-ui text-muted-foreground">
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
      {children}
      </StageBody>
    </StagePage>
  );
}
