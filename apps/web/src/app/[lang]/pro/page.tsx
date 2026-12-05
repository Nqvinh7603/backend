import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/page-header";
import { getQuestionDeck } from "@/features/interview/server/catalog";
import { PlansCompare } from "@/features/pro/plans-compare";
import { getPublicPlans } from "@/features/pro/server/plans";
import { ProReferralLine } from "@/features/referral/referral-banner";
import { getStrings, isLocale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

const TEXT = {
  vi: { title: "Gói và quyền lợi", lead: "So sánh Khách, Thành viên và Pro. Tạo tài khoản là miễn phí; Pro mở thêm câu chuyên sâu, phỏng vấn thử và chấm bài tự động.", meta: "So sánh gói SteelReed: đọc thử miễn phí không cần tài khoản, thành viên miễn phí, và Pro cho câu phỏng vấn Java backend chuyên sâu." },
  en: { title: "Plans and features", lead: "Compare Guest, Member and Pro. An account is free; Pro adds in-depth questions, mock interviews and automatic grading.", meta: "Compare SteelReed plans: try it free without an account, free membership, and Pro for in-depth Java backend interview questions." },
};

export async function generateMetadata({ params }: PageProps<"/[lang]/pro">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  return pageMetadata({ locale: lang, path: "/pro/", title: TEXT[lang].title, description: TEXT[lang].meta, siteName: getStrings(lang).siteTitle });
}

// Bảng giá công khai (không cần đăng nhập, có trong sitemap). Thanh toán vẫn ở /me/pro (cần đăng nhập).
export default async function PlansPage({ params }: PageProps<"/[lang]/pro">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [deck, plans] = await Promise.all([getQuestionDeck(lang), getPublicPlans(lang)]);
  const free = deck.filter((card) => card.access === "free").length;
  return (
    <PageBody className="max-w-[64rem]">
      <PageHeader title={TEXT[lang].title} lead={TEXT[lang].lead} />
      <PlansCompare locale={lang} free={free} pro={deck.length - free} initialPlans={plans} />
      <ProReferralLine locale={lang} />
    </PageBody>
  );
}
