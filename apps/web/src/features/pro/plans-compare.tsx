"use client";

import { Check, LockKeyhole, Minus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { BandPulse } from "@/components/hub-band";
import { PageStage, StageBody, StagePage, StageTitle } from "@/components/page-stage";
import { Button } from "@/components/ui/button";
import { api } from "@/features/api/client";
import { ownedLine, ownedPlan, ownedStrings, type OwnedPlan } from "./owned-plan";
import { useProStatus } from "./use-pro-status";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import { communityStrings } from "@/features/community/community";
import { CommunityLink } from "@/features/community/community-link";
import { TopicArt, type TopicArtId } from "@/features/interview/topic-art";
import type { CoverId } from "@/features/notebook/notebook-cover";
import { exerciseTabHref } from "@/features/practice/exercise-tabs";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { parseDeals, runningDeals, withDeals, type AutoDeal, type DealPlan } from "./auto-deal";
import { bannerAudienceOf } from "@/features/banner/banner";
import { offerDeal, offerFor, type BannerOffer } from "./banner-offer";
import { paidThisWeekLine } from "./checkout-hints";
import { AI_ANSWERS_PER_DAY } from "./limits";
import { fromPerMonth } from "./plan-note";
import type { PlanArtId } from "./plan-art";
import { PlanBoard, PlanSwitch, type BoardTile } from "./plan-board";
import { policyPath } from "./policy";
import { planChangeLine } from "./price-change";
import { proStrings } from "./strings";
import { timedPromoUntil } from "./deal";
import { DealCountdown } from "./deal-countdown";
import { discountLine, formatDeadline, maxPlansOnly } from "./max";
import { TIER_COVERS, type Tier } from "./tier-covers";
import { DEFAULT_TRIAL_PER_DAY } from "./upsell";
import { proofItems, trustStrings, WEEK_PLAN } from "./trust";
import type { VoucherQuote } from "./voucher";
import { effectivePrice, formatThousands, formatVnd, isDayPlan, planOrder, proPlansOnly, type ProPlan, type SiteProof } from "./types";
import "@/features/notebook/notebook.css";
import "./plans.css";

// Trang /pro (01/12/2026, làm lại 09/12/2026 khi thêm Pro Max: chủ dự án thấy bốn thẻ chật, giá chồng ba dòng, nhãn tràn
// khỏi thẻ, cột Khách gần như toàn "—"). Giờ là hai hoặc ba thẻ cao bằng nhau: Miễn phí (gộp Khách và Thành viên), Pro,
// và Pro Max khi API bán gói Max (đã ra mắt, hoặc nhân sự xem trước). Mỗi thẻ một giá in to ("từ 16.000đ/tháng") và các
// gói là dòng kẻ một hàng; bảng so sánh có cùng các cột đó, cột đầu dính khi cuộn ngang ở điện thoại.
// Công khai và lập chỉ mục. Giá lấy từ GET /api/pro/plans; "Gói hiện tại" theo useCurrentUser.

type Cell = boolean | string;
// tile: dòng này có một ô trên bảng "gói này mở gì" ở đầu trang (gói mở trọn, hình, nơi tới).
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
          free: { name: "Miễn phí", tagline: "Đăng ký bằng Google hoặc email", body: "Đọc đủ đáp án câu miễn phí, lưu tiến độ, ôn theo lịch, lộ trình và mô phỏng.", cta: "Tạo tài khoản" },
          pro: { name: "Pro", tagline: "Ôn phỏng vấn đến tận gốc", body: `Mở ${pro} câu chuyên sâu, phỏng vấn thử bấm giờ và chấm bài tự động.`, cta: "Mở khoá Pro" },
          max: { name: "Pro Max", tagline: "Thực chiến", body: `Mọi thứ của Pro, cộng ${max > 0 ? `${max} câu thực chiến senior, ` : ""}mọi bài Review PR, mọi lab xử lý sự cố và huy hiệu kỹ năng trên hồ sơ.`, cta: "Chọn Pro Max" },
        },
        freePerks: [`Đáp án đầy đủ ${free} câu miễn phí`, "Lưu tiến độ, ôn lại theo lịch", "Lộ trình, mô phỏng, bài tập SQL"],
        guest: "Chưa muốn đăng ký? Khách vẫn đọc được thẻ chốt của câu miễn phí và làm trắc nghiệm.",
        tryGuest: "Đọc thử không cần tài khoản",
        from: "từ",
        perMonth: "/tháng",
        onTop: "Đang có Pro thì Pro tạm dừng, chạy tiếp đủ ngày khi Max hết.",
        plansLabel: (name: string) => `Các gói ${name}`,
        lifetimeShort: "Trọn đời",
        // Thẻ Max (20/12/2026, chủ dự án: Pro và Max trông như nhau): chỉ ghi phần Max thêm so với Pro, số thật.
        maxPerks: ["Mọi thứ của Pro", ...(max > 0 ? [`+${max} câu chỉ có ở Pro Max`] : []), `${MC.reviewPr} bài Review PR do AI viết`, `${MC.incidentLabs} lab xử lý sự cố production`, `AI chấm phỏng vấn thử ${AI.max} câu/ngày (Pro: ${AI.pro})`],
        proToMax: "Cần câu thực chiến senior, Review PR, lab sự cố?",
        proToMaxLink: "Xem Pro Max",
        maxOnly: "Chỉ có ở Pro Max",
        // Nhóm quyền lợi riêng của Max (ma trận chủ dự án duyệt 09/12/2026). Dự án thực chiến đầy đủ chưa có: ghi thật "Sắp có".
        maxGroup: {
          title: "Thực chiến",
          maxOnly: true,
          rows: [
            ...(max > 0 ? [{ label: "Câu hỏi thực chiến senior", tile: TILES.senior, hint: "Sự cố production, hệ thống phân tán, hiệu năng", cells: [false, false, `${max} câu`] }] : []),
            { label: "Review PR", tile: TILES.reviewPr, hint: "Tìm lỗi trong PR do AI viết", cells: ["1 bài thử", "3 bài thử", `Cả ${MC.reviewPr} bài`] },
            { label: "Lab xử lý sự cố", tile: TILES.incident, hint: "Sự cố production giả lập", cells: ["1 bài thử", "3 bài thử", `Cả ${MC.incidentLabs} lab`] },
            { label: "Dự án thực chiến", cells: [false, false, "Sắp có"] },
            { label: "Huy hiệu kỹ năng", hint: "Hiện trên hồ sơ", cells: [false, false, true] },
          ],
        } satisfies Group,
        maxQ: "Đang có Pro mà mua Max thì sao?",
        maxA: "Pro còn lại (mua, trong combo hay được tặng) tạm dừng khi Max chạy, Max hết thì chạy tiếp đủ số ngày. Tiền Pro không trừ vào giá Max. Có Pro trọn đời: giữ nguyên và được giảm 20% giá Max.",
        current: "Gói hiện tại",
        using: "Đang dùng",
        loadingPrice: "Đang tải giá…",
        tableTitle: "So sánh chi tiết",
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
              { label: "Lộ trình, mô phỏng", tile: TILES.roadmap, cells: [true, true] },
              { label: "Bài tập SQL", tile: TILES.sql, hint: "Ai cũng chạy được SQL trên dữ liệu mẫu", cells: ["Chấm bài miễn phí", "Chấm cả bài Pro, có lời giải"] },
              { label: "Chạy code, chấm tự động", tile: TILES.code, hint: "Kèm lời giải", cells: [`Thử ${TRIAL.code} bài/ngày`, `${DL.codeRuns} lượt/ngày`] },
              { label: "Lab AWS gõ lệnh thật", hint: "Chấm trên máy AWS giả lập riêng", cells: ["Bài đầu", "Mọi bài"] },
              { label: "Kiểm tra trình độ", hint: "20 câu, biết mình hổng phần nào", cells: ["Phần yếu nhất", "Điểm từng chủ đề"] },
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
        mentor: "Muốn có người kèm riêng?",
        mentorAction: "Xem Mentor 1:1",
        yes: "Có",
        no: "Không",
        band: {
          free: "câu miễn phí",
          pro: "câu chuyên sâu",
          week: "Pro 7 ngày",
          tryWeek: "Thử Pro 7 ngày",
          renew: "Gia hạn Pro",
          readFree: "Đọc câu miễn phí",
          panel: "Câu chuyên sâu",
          panelLabel: (n: number) => `${n} câu mở bằng Pro`,
          more: (n: number) => `Xem cả ${n} câu`,
        },
      }
    : {
        tiers: {
          free: { name: "Free", tagline: "Sign up with Google or email", body: "Full answers to free questions, saved progress, scheduled review, roadmap and simulations.", cta: "Create an account" },
          pro: { name: "Pro", tagline: "Interview prep down to the root", body: `${pro} in-depth questions, timed mock interviews and automatic grading.`, cta: "Unlock Pro" },
          max: { name: "Pro Max", tagline: "Hands-on", body: `Everything in Pro, plus ${max > 0 ? `${max} hands-on senior questions, ` : ""}every Review PR exercise, every incident lab and skill badges on your profile.`, cta: "Choose Pro Max" },
        },
        freePerks: [`Full answers to ${free} free questions`, "Saved progress, scheduled review", "Roadmap, simulations, SQL exercises"],
        guest: "Not ready to sign up? Guests can still read the key cards of free questions and take the quiz.",
        tryGuest: "Try it without an account",
        from: "from",
        perMonth: "/month",
        onTop: "Any Pro you have pauses and resumes with the same days left when Max ends.",
        plansLabel: (name: string) => `${name} plans`,
        lifetimeShort: "Lifetime",
        maxPerks: ["Everything in Pro", ...(max > 0 ? [`+${max} questions only in Pro Max`] : []), `${MC.reviewPr} Review PR exercises on AI-written code`, `${MC.incidentLabs} production incident labs`, `AI-graded mock interview: ${AI.max} answers/day (Pro: ${AI.pro})`],
        proToMax: "Want hands-on senior questions, Review PR and incident labs?",
        proToMaxLink: "See Pro Max",
        maxOnly: "Only in Pro Max",
        maxGroup: {
          title: "Hands-on",
          maxOnly: true,
          rows: [
            ...(max > 0 ? [{ label: "Hands-on senior questions", tile: TILES.senior, hint: "Production incidents, distributed systems, performance", cells: [false, false, `${max} questions`] }] : []),
            { label: "Review PR", tile: TILES.reviewPr, hint: "Find bugs in AI-written PRs", cells: ["1 trial", "3 trials", `All ${MC.reviewPr}`] },
            { label: "Incident labs", tile: TILES.incident, hint: "Simulated production incidents", cells: ["1 trial", "3 trials", `All ${MC.incidentLabs}`] },
            { label: "Real-world projects", cells: [false, false, "Coming soon"] },
            { label: "Skill badges", hint: "Shown on your profile", cells: [false, false, true] },
          ],
        } satisfies Group,
        maxQ: "I already have Pro. What happens if I buy Max?",
        maxA: "The Pro you have left (bought, part of a combo or gifted) pauses while Max runs and resumes with the same number of days when Max ends. It does not lower the Max price. Lifetime Pro stays as it is and gets 20% off Max.",
        current: "Your plan",
        using: "Current plan",
        loadingPrice: "Loading price…",
        tableTitle: "Compare in detail",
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
              { label: "Roadmap, simulations", tile: TILES.roadmap, cells: [true, true] },
              { label: "SQL exercises", tile: TILES.sql, hint: "Everyone can run SQL on the sample data", cells: ["Free ones graded", "Pro ones graded too, with solutions"] },
              { label: "Run code, auto-grading", tile: TILES.code, hint: "With solutions", cells: [`Try ${TRIAL.code} exercises a day`, `${DL.codeRuns} runs a day`] },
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
        mentor: "Want someone to work with you one on one?",
        mentorAction: "See Mentor 1:1",
        yes: "Yes",
        no: "No",
        band: {
          free: "free questions",
          pro: "in-depth questions",
          week: "Pro for 7 days",
          tryWeek: "Try Pro for 7 days",
          renew: "Renew Pro",
          readFree: "Read free questions",
          panel: "In-depth questions",
          panelLabel: (n: number) => `${n} open with Pro`,
          more: (n: number) => `See all ${n} questions`,
        },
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

// Các cột của bảng: Miễn phí, Pro, rồi Max khi có. Dòng cũ thì Max giống Pro; nhóm "Thực chiến" chỉ có khi có Max.
// Dòng ghi đủ 3 ô (Miễn phí, Pro, Max) thì giữ nguyên khi có Max, bỏ ô Max khi không có (vd hạn mức AI mỗi ngày).
export function compareGroups(groups: Group[], maxGroup: Group, hasMax: boolean): Group[] {
  if (!hasMax) return groups.map((group) => ({ ...group, rows: group.rows.map((row) => ({ ...row, cells: row.cells.slice(0, 2) })) }));
  return [...groups.map((group) => ({ ...group, rows: group.rows.map((row) => ({ ...row, cells: row.cells.length >= 3 ? row.cells : [...row.cells, row.cells[1]] })) })), maxGroup];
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
  return `${localePath(locale, CHECKOUT)}?plan=${plan.code}${plan.deal?.code ? `&voucher=${plan.deal.code}` : ""}`;
}

// Gói Max mà nút của cột Max mở: gói đang có ưu đãi (tự áp hay theo mã), không thì gói 3 tháng, không nữa thì gói đầu tiên. Trước
// 24/12/2026 chỉ nhận ưu đãi theo mã, nên lúc Max 1 tháng tự giảm còn 49.000đ nút vẫn mở Max 3 tháng 249.000đ.
export function maxPlanToOpen(plans: DealPlan[]): DealPlan | undefined {
  return plans.find((plan) => plan.deal) ?? plans.find((plan) => plan.months === 3) ?? plans[0];
}

const dealUntil = (locale: Locale, endsAt: string) => (locale === "vi" ? `Giá ưu đãi tới ${formatDeadline(locale, endsAt)}` : `Deal price until ${formatDeadline(locale, endsAt)}`);

// Các gói của một tầng: mỗi gói một dòng kẻ, độ dài bên trái, giá (và giá gạch khi có ưu đãi thật) bên phải. Gói 7 ngày
// (lối vào ít rủi ro) với người chưa có Pro: dòng nền ngả xanh + chữ "Thử trước".
function PlanRows({ locale, plans, label, lifetime, tryCode }: { locale: Locale; plans: DealPlan[]; label: string; lifetime: string; tryCode?: string | null }) {
  const text = proStrings(locale);
  return (
    <ul aria-label={label} className="divide-y divide-border border-y border-border">
      {plans.map((plan) => {
        const price = effectivePrice(plan);
        const isTry = plan.code === tryCode;
        const change = planChangeLine(plan, locale);
        return (
          <li key={plan.code} className={cn("flex min-h-10 flex-wrap items-center justify-between gap-x-3 gap-y-0.5 py-2", isTry && "-mx-2 bg-[color-mix(in_srgb,var(--primary)_9%,transparent)] px-2")}>
            <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-ui text-foreground">
              {lengthLabel(locale, plan, lifetime)}
              {(plan.bonusMonths ?? 0) > 0 && <span className="text-meta font-semibold text-primary">{text.bonusShort(plan.bonusMonths!)}</span>}
              {isTry && <span className="text-meta font-semibold whitespace-nowrap text-primary">{trustStrings(locale).weekTry}</span>}
            </span>
            <span className="shrink-0 text-right tabular-nums">
              {price.price < price.regular && <s className="mr-2 text-meta text-muted-foreground">{formatVnd(price.regular)}</s>}
              <span className="text-ui font-semibold text-foreground">{formatVnd(price.price)}</span>
            </span>
            {plan.deal?.endsAt && (
              <span className="basis-full text-right text-meta font-semibold text-primary tabular-nums">
                {dealUntil(locale, plan.deal.endsAt)}
                {plan.deal.code && (
                  <Link href={planHref(locale, plan)} prefetch={false} className="ml-2 underline underline-offset-4">
                    {locale === "vi" ? "Mã" : "Code"} {plan.deal.code}
                  </Link>
                )}
              </span>
            )}
            {change && <span className="basis-full text-right text-meta text-muted-foreground tabular-nums">{change}</span>}
          </li>
        );
      })}
    </ul>
  );
}

type Pitch = { name: string; plan: DealPlan | null; isFree?: boolean; action: { label: string; href: string } | null; note: string; offer: DealPlan | null };

// Tên, giá, ưu đãi đang chạy và nút của gói đang chọn. Cả ba gói nằm chồng trong một ô lưới nên đổi gói không làm trang xê dịch.
function PlanPitch({ locale, pitch, isPicked, lifetime }: { locale: Locale; pitch: Pitch; isPicked: boolean; lifetime: string }) {
  const { plan, offer } = pitch;
  const price = plan && effectivePrice(plan);
  const isOwnDeal = offer !== null && offer.code === plan?.code;
  return (
    <div className="pb-pitch" data-picked={isPicked || undefined} aria-hidden={!isPicked} inert={!isPicked}>
      <p className="pb-price-name">
        {pitch.name}
        {price && price.price < price.regular && <s className="ml-3 font-normal text-muted-foreground tabular-nums">{formatVnd(price.regular)}</s>}
      </p>
      <p className="pb-price-number">{pitch.isFree ? "0đ" : price ? formatVnd(price.price) : <BandPulse className="h-16 w-60" />}</p>
      {offer?.deal && (
        <p className="pb-offer">
          <Link href={planHref(locale, offer)} prefetch={false}>
            {!isOwnDeal && (
              <span>
                {lengthLabel(locale, offer, lifetime)} <s>{formatVnd(effectivePrice(offer).regular)}</s> <strong>{formatVnd(effectivePrice(offer).price)}</strong>
              </span>
            )}
            {offer.deal.code && (
              <span>
                {locale === "vi" ? "Mã" : "Code"} <strong>{offer.deal.code}</strong>
              </span>
            )}
            {offer.deal.endsAt && <span>{`${locale === "vi" ? "tới" : "until"} ${formatDeadline(locale, offer.deal.endsAt)}`}</span>}
          </Link>
        </p>
      )}
      <div className="mt-4 flex min-h-12 flex-wrap items-center gap-x-6 gap-y-3">
        {pitch.action ? (
          <Link href={pitch.action.href} prefetch={false} className="ps-action press">
            {pitch.action.label}
          </Link>
        ) : (
          <BandPulse className="h-12 w-44" />
        )}
        <a href="#compare-title" className="inline-flex min-h-6 items-center text-ui font-semibold text-foreground underline decoration-border-strong underline-offset-4 hover:decoration-foreground">
          {locale === "vi" ? "So sánh chi tiết" : "Compare in detail"}
        </a>
      </div>
      {/* Giá chưa về: câu có số tiền chỉ giữ chỗ, không hiện. */}
      <p className={cn("mt-4 max-w-prose text-ui text-muted-foreground", !pitch.isFree && !plan && "invisible")}>{pitch.note}</p>
    </div>
  );
}

// Một câu chuyên sâu thật (server chọn: hai câu mỗi cấp, mỗi câu một chủ đề).
export type ProSample = { title: string; level: "junior" | "mid" | "senior"; href: string; topic: string; cover: CoverId; art: TopicArtId };

const NO_OFFERS: BannerOffer[] = [];

const LEVEL_LABEL = { junior: "Junior", mid: "Mid", senior: "Senior" } as const;

export function PlansCompare({ locale, title, lead, free, pro, max = 0, initialPlans, initialDeals = [], offers = NO_OFFERS, proof: siteProof = null, samples = [], notebooks, children }: { locale: Locale; title: string; lead: string; free: number; pro: number; max?: number; initialPlans: ProPlan[] | null; initialDeals?: AutoDeal[]; offers?: BannerOffer[]; proof?: SiteProof | null; samples?: ProSample[]; notebooks?: ReactNode; children?: ReactNode }) {
  const t = strings(locale, free, pro, max);
  const shared = proStrings(locale);
  const community = communityStrings(locale);
  const policy = [shared.noRenewal];
  const { user, isLoading } = useCurrentUser();
  const { plans, paidThisWeek } = usePlans(locale, initialPlans, initialDeals, useCodedDeal(locale, offers, isLoading ? null : bannerAudienceOf(user)));
  const [picked, setPicked] = useState<Tier | null>(null);
  const proof = paidThisWeekLine(paidThisWeek, locale);
  // Người đang có gói: hỏi thêm hạn của từng tầng để thẻ nói đúng "đang dùng tới…, mua thêm cộng từ…" và mở nút gia hạn.
  const { status } = useProStatus(locale, isProUser(user) && !user?.bypass);
  const [readAt] = useState(() => Date.now());
  const owned: Partial<Record<Tier, OwnedPlan | null>> = { pro: ownedPlan(status, "PRO", readAt), max: ownedPlan(status, "MAX", readAt) };
  const current: Tier | null = isLoading || !user ? null : user.max && !user.bypass ? "max" : isProUser(user) ? "pro" : "free";
  // Có Pro bất kỳ (kể cả Pro nằm trong Max): không mời gói thử 7 ngày nữa.
  const hasPro = current === "pro" || current === "max";
  // Lúc chưa biết là ai (cả HTML từ server) coi như khách: nút chính là "Tạo tài khoản".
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
  // dòng "thích thì nâng cấp" (19k được trừ khi nâng cấp trong 7 ngày) luôn hiện vì đó là quy tắc chung.
  const weekPlan = tierPlans.pro.find((plan) => plan.code === WEEK_PLAN);
  const tryCode = weekPlan && !hasPro ? weekPlan.code : null;
  // Nút chính: khách thì "Tạo tài khoản"; thành viên thì Pro; người có Pro thì Max (nếu có).
  const primary: Tier = isGuest ? "free" : hasPro ? "max" : "pro";
  const maxPlan = maxPlanToOpen(tierPlans.max);
  const href: Record<Tier, string> = {
    free: `${localePath(locale, "/signup/")}?next=${encodeURIComponent(localePath(locale, "/interview/"))}`,
    pro: localePath(locale, CHECKOUT),
    // Đang có ưu đãi cho một gói Max thì nút mở đúng gói đó (giá "từ" trên thẻ tính theo nó); không thì gói 3 tháng.
    max: maxPlan ? planHref(locale, maxPlan) : localePath(locale, CHECKOUT),
  };
  // Đầu trang nói đúng gói đang chọn. Pro: gói 7 ngày cho người chưa có Pro, gói 1 tháng cho người gia hạn. Max: gói 1 tháng.
  const byMonths = (list: DealPlan[], months: number) => list.find((plan) => plan.months === months && !isDayPlan(plan) && !plan.lifetime) ?? list[0] ?? null;
  const proPlan = !hasPro && weekPlan ? weekPlan : byMonths(tierPlans.pro, 1);
  const maxMonth = byMonths(tierPlans.max, 1);
  const offerOf = (list: DealPlan[]) => list.find((plan) => plan.deal) ?? null;
  const pitchName = (tier: "pro" | "max", plan: DealPlan | null) => (plan ? `${t.tiers[tier].name} ${lengthLabel(locale, plan, t.lifetimeShort).toLowerCase()}` : tier === "pro" ? t.band.week : t.tiers.max.name);
  const pitches: Record<Tier, Pitch> = {
    free: { name: t.tiers.free.name, plan: null, isFree: true, offer: null, note: t.tiers.free.body, action: isGuest ? { label: t.tiers.free.cta, href: href.free } : { label: t.band.readFree, href: localePath(locale, "/interview/") } },
    pro: {
      name: pitchName("pro", proPlan),
      plan: proPlan,
      offer: offerOf(tierPlans.pro),
      note: !hasPro && (weekPlan || plans === null) ? trustStrings(locale).weekTryLine(weekPlan ? formatThousands(weekPlan.priceVnd) : "00") : t.tiers.pro.body,
      action: proPlan && { label: hasPro ? t.band.renew : proPlan === weekPlan ? t.band.tryWeek : t.tiers.pro.cta, href: planHref(locale, proPlan) },
    },
    max: { name: pitchName("max", maxMonth), plan: maxMonth, offer: offerOf(tierPlans.max), note: current === "pro" ? t.onTop : t.tiers.max.body, action: maxMonth && { label: t.tiers.max.cta, href: planHref(locale, maxMonth) } },
  };
  const shownTiers: Tier[] = holdsMax ? ["free", "pro", "max"] : tiers;
  const shown = picked ?? (hasPro && hasMax ? "max" : "pro");
  // Ô của bảng "gói này mở gì" lấy thẳng từ các dòng của bảng so sánh (nhãn + ba ô), xếp theo gói mở trọn.
  const tiles: BoardTile[] = compareGroups(t.groups, t.maxGroup, hasMax || holdsMax)
    .flatMap((group) => group.rows)
    .flatMap(({ tile, label, cells }) => (tile ? [{ key: label, label, cells, from: tile.from, art: tile.art, href: tile.path.startsWith("/") ? localePath(locale, tile.path) : exerciseTabHref(locale, tile.path as "review-pr"), order: TILE_ORDER.indexOf(tile) }] : []))
    .sort((a, b) => a.order - b.order);

  return (
    <StagePage>
      <PageStage
        labelledBy="pro-title"
        aside={<PlanBoard locale={locale} tiers={shownTiers} tiles={tiles} tier={shown} />}
      >
        <StageTitle id="pro-title" title={title} lead={lead} />
        <div className="pb-price">
          <PlanSwitch locale={locale} tiers={shownTiers.map((id) => ({ id, name: t.tiers[id].name }))} tier={shown} onPick={setPicked} />
          <div className="pb-pitches">
            {shownTiers.map((id) => (
              <PlanPitch key={id} locale={locale} pitch={pitches[id]} isPicked={id === shown} lifetime={t.lifetimeShort} />
            ))}
          </div>
        </div>
        {/* Số thật từ API (có sẵn trong HTML, mỗi số chỉ hiện khi từ 20 trở lên): mỗi số một phần tử, cách nhau bằng khoảng trống. */}
        {proofItems(siteProof, locale).length > 0 && (
          <ul className="mt-2 flex max-w-prose flex-wrap gap-x-4 gap-y-0.5 text-ui text-muted-foreground tabular-nums">
            {proofItems(siteProof, locale).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        )}
      </PageStage>
      <StageBody className="grid min-w-0 grid-cols-1 gap-12 sm:gap-16">

      {/* Mỗi gói một thẻ, nửa trên là màu của gói. Khung rộng: lưới con (subgrid) để tên, giá, nút, số câu mở, các gói và mô tả của mọi cột nằm trên cùng một hàng. */}
      <ul className="pp-cards" data-columns={hasMax || holdsMax ? 3 : 2}>
        {tiers.map((tier) => {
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
                  <p className="text-ui">{info.tagline}</p>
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
              {/* Nút + một dòng dưới, cao cố định: /api/me về (khách → thành viên) chỉ đổi chữ, thẻ không co lại. */}
              <div className="pp-top grid content-start gap-2 md:min-h-28">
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
                {tier === "free" && isGuest && (
                  <Link href={localePath(locale, "/interview/")} prefetch={false} className="inline-flex min-h-6 items-center justify-center text-ui font-semibold text-primary underline-offset-4 hover:underline">
                    {t.tryGuest}
                  </Link>
                )}
              </div>
              {/* Giá chưa về: giữ chỗ cho năm dòng gói để phần dưới không bị đẩy. */}
              <div className={cn("pp-plans", isPaid && plans === null && "min-h-56")}>
                {isPaid ? (
                  tierPlans[tier].length > 0 && <PlanRows locale={locale} plans={tierPlans[tier]} label={t.plansLabel(info.name)} lifetime={t.lifetimeShort} tryCode={tier === "pro" ? tryCode : null} />
                ) : (
                  <ul aria-label={info.body} className="grid gap-2 text-desc text-foreground">
                    {t.freePerks.map((line) => (
                      <li key={line} className="flex gap-2">
                        <Check className="mt-1 size-4 shrink-0 text-primary" aria-hidden />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="pp-more grid content-start gap-3">
                {tier === "max" ? (
                  <ul aria-label={info.body} className="grid gap-2 text-desc text-foreground">
                    {t.maxPerks.map((line, index) => (
                      <li key={line} className={cn("flex gap-2", index === 0 && "font-semibold")}>
                        <Check className="mt-1 size-4 shrink-0 text-primary" aria-hidden />
                        <span className="min-w-0">{line}</span>
                      </li>
                    ))}
                  </ul>
                ) : isPaid ? (
                  <p className="text-desc text-foreground">{info.body}</p>
                ) : (
                  <p className="text-desc text-muted-foreground">{t.guest}</p>
                )}
                {tier === "pro" && hasMax && (
                  <p className="text-meta text-muted-foreground">
                    {t.proToMax}{" "}
                    <a href="#pro-max" className="font-semibold text-foreground underline decoration-border-strong underline-offset-4 hover:decoration-foreground">
                      {t.proToMaxLink}
                    </a>
                  </p>
                )}
                {isPaid && (
                  <ul className="grid gap-1.5 text-meta text-muted-foreground">
                    {(tier === "max" ? [t.onTop, ...policy] : policy).map((line) => (
                      <li key={line} className="flex gap-2">
                        <Check className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          );
        })}
        {holdsMax && <li className="pp-card max-md:hidden" aria-hidden="true" />}
      </ul>
      {samples.length > 0 && (
        <section aria-labelledby="pro-samples">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <h2 id="pro-samples" className="text-heading text-foreground">
              {t.band.panel}
            </h2>
            <Link href={localePath(locale, "/interview/")} prefetch={false} className="inline-flex min-h-6 items-center text-ui font-semibold text-primary underline-offset-4 hover:underline">
              {t.band.more(free + pro + max)}
            </Link>
          </div>
          <p className="mt-1 text-lead text-foreground">{t.band.panelLabel(pro)}</p>
          <ul className="pp-samples mt-5">
            {samples.map((item) => (
              <li key={item.href} data-nb-book={item.cover}>
                <Link href={item.href} prefetch={false} className="pp-sample">
                  <span className="pp-sample-title">{item.title}</span>
                  <span className="pp-sample-meta">
                    <LockKeyhole className="size-4" aria-hidden="true" />
                    {LEVEL_LABEL[item.level]}
                  </span>
                  <TopicArt art={item.art} className="pp-sample-art" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {notebooks}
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
        <dl className="mt-8 grid gap-x-10 gap-y-6 md:grid-cols-2 min-[75rem]:grid-cols-3">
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
          {t.mentor}{" "}
          <Link href={localePath(locale, "/mentor/")} prefetch={false} className="font-semibold text-primary underline-offset-4 hover:underline">
            {t.mentorAction}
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
