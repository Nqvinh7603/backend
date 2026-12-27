import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { getInterviewTopics, getQuestionDeck, maxQuestionCount } from "@/features/interview/server/catalog";
import { getPracticeSummaries } from "@/features/practice/server/catalog";
import { ProCheckout } from "@/features/pro/checkout";
import { CheckoutHeader } from "@/features/pro/checkout-header";
import { countUnlocks } from "@/features/pro/checkout-unlocks";
import { ProGiftBox } from "@/features/pro/gift-box";
import { OrderHistory } from "@/features/pro/order-history";
import { proStrings } from "@/features/pro/strings";
import { ProReferralLine } from "@/features/referral/referral-banner";
import { getSqlExercises } from "@/features/sql-practice/server/catalog";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/me/pro">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: proStrings(lang).checkout.title, robots: { index: false, follow: false } } : {};
}

// Mở khoá Pro: mã tặng Pro (?gift=), chọn gói, thanh toán VietQR, hoặc xin mở Pro miễn phí; cuối trang là Lịch sử đơn. Nằm dưới /me nên đã cần đăng nhập (proxy.ts).
export default async function ProPage({ params }: PageProps<"/[lang]/me/pro">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  // Số câu chỉ có ở Pro Max (đếm lúc build): dòng mời Max cho người đang có Pro trả phí ghi đúng số, không viết cứng.
  const [deck, topics, exercises] = await Promise.all([getQuestionDeck(lang), getInterviewTopics(lang), getPracticeSummaries(lang)]);
  const maxQuestions = maxQuestionCount(deck);
  const unlocks = countUnlocks(deck, topics, [...exercises, ...getSqlExercises(lang)]);
  return (
    <PageBody className="max-w-[48rem]">
      {/* Trang làm việc: chỉ tên và một câu dẫn, để phần chọn gói và mã QR lên sớm. */}
      <CheckoutHeader locale={lang} />
      <div className="mt-4">
        <ProGiftBox locale={lang} />
      </div>
      <ProCheckout locale={lang} maxQuestions={maxQuestions} unlocks={unlocks} />
      <ProReferralLine locale={lang} />
      <OrderHistory locale={lang} />
    </PageBody>
  );
}
