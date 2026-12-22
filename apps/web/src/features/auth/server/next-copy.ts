import "server-only";
import { connection } from "next/server";
import type { Access } from "@/features/content/status";
import { getTopic } from "@/features/interview/server/catalog";
import { getPostAccess, getPosts } from "@/features/posts/server/content";
import { runningDeals, withDeals, type DealPlan } from "@/features/pro/auto-deal";
import { formatDeadline } from "@/features/pro/max";
import { getPublicPricing, type PublicPricing } from "@/features/pro/server/plans";
import { comboAsPlan, effectivePrice, formatVnd } from "@/features/pro/types";
import type { Locale } from "@/lib/i18n";
import { nextIntent } from "../next-intent";
import { nextStrings, type Lock, type NextCopy } from "../next-strings";

const LOCKS: Record<Access, Lock> = { free: "free", pro: "pro", pro_only: "proOnly", max: "max" };

// Câu chữ của màn đăng ký / đăng nhập cho ?next= này; null = đích lạ, bài / câu không có (hay đang ẩn), gói không bán: màn
// giữ câu chung. Tên và giá đều tra từ nội dung và bảng giá đang chạy.
export async function nextCopy(locale: Locale, next: string | string[] | undefined): Promise<NextCopy | null> {
  const intent = nextIntent(next);
  if (!intent) return null;
  const text = nextStrings(locale);
  if (intent.kind === "question") {
    const question = (await getTopic(locale, intent.topic))?.questions.find((item) => item.slug === intent.slug);
    return question ? text.question(question.title, question.max ? "max" : LOCKS[question.access]) : null;
  }
  if (intent.kind === "post") {
    const post = (await getPosts(locale)).find((item) => item.slug === intent.slug);
    return post ? text.post(post.title, LOCKS[await getPostAccess(locale, intent.slug)]) : null;
  }
  if (intent.kind === "checkout") {
    const pricing = await getPublicPricing(locale);
    // Giá theo giờ hiện tại: chỉ tính khi có người mở trang, không lúc Next dựng sẵn (Date.now() lúc đó là lỗi).
    await connection();
    return checkoutCopy(locale, intent, pricing, Date.now());
  }
  return text.sections[intent.kind];
}

// Giá người mua mới trả lúc này. Link có mã riêng (?voucher=) thì chỉ ghi tên gói: giá theo mã do trang thanh toán tính.
export function checkoutCopy(locale: Locale, { plan: code, hasVoucher }: { plan: string; hasVoucher: boolean }, pricing: PublicPricing | null, now: number): NextCopy | null {
  if (!pricing) return null;
  const sold: DealPlan[] = [...withDeals(pricing.plans, runningDeals(pricing.deals, now)), ...(pricing.combo ? [comboAsPlan(pricing.combo)] : [])];
  const plan = sold.find((item) => item.code === code);
  if (!plan) return null;
  const until = plan.deal?.endsAt ? formatDeadline(locale, plan.deal.endsAt) : null;
  return nextStrings(locale).checkout(plan.name, hasVoucher ? null : formatVnd(effectivePrice(plan, now).price), hasVoucher ? null : until);
}
