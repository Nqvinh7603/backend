import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CourseBlock } from "@/features/course/pro-block";
import { getPublicCourse } from "@/features/course/server/api";
import { groupLook } from "@/features/interview/group-look";
import { getSiteBanners } from "@/features/banner/server";
import { bannerOffers } from "@/features/pro/banner-offer";
import { freeQuestionCount, getQuestionDeck } from "@/features/interview/server/catalog";
import { PlansCompare, type ProSample } from "@/features/pro/plans-compare";
import { NotebookBlock } from "@/features/pro/notebook-block";
import { getNotebookFromPrice } from "@/features/pro/server/notebook-price";
import { getPublicPricing, getPublicProof } from "@/features/pro/server/plans";
import { formatVnd } from "@/features/pro/types";
import { ProReferralLine } from "@/features/referral/referral-banner";
import { getStrings, isLocale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

const TEXT = {
  vi: { title: "Gói và quyền lợi", heading: "Bạn cần gói nào?", lead: "Mới học thì cứ dùng phần miễn phí, chưa cần mua gì. Sắp đi phỏng vấn thì Pro là đủ. Đi làm rồi, muốn tập review code và xử lý sự cố thì lấy Pro Max.", meta: "So sánh gói SteelReed: đọc thử miễn phí không cần tài khoản, thành viên miễn phí, và Pro cho câu phỏng vấn Java backend chuyên sâu." },
  en: { title: "Plans and features", heading: "Which plan do you need?", lead: "Just starting out? Stay on the free part, there is nothing to buy yet. If an interview is coming up, Pro is enough. If you already work and want to practise code review and incidents, take Pro Max.", meta: "Compare SteelReed plans: try it free without an account, free membership, and Pro for in-depth Java backend interview questions." },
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
  const [deck, pricing, proof, notebookFrom, banners, course] = await Promise.all([getQuestionDeck(lang), getPublicPricing(lang), getPublicProof(lang), getNotebookFromPrice(lang), getSiteBanners(), getPublicCourse("ewallet")]);
  const free = freeQuestionCount(deck);
  // Câu chỉ có ở Pro Max (21/12/2026): Pro ghi đúng số câu Pro mở, Max ghi phần thêm.
  const max = deck.filter((card) => card.max).length;
  // Vài câu chuyên sâu thật, hai câu mỗi cấp Junior → Senior, mỗi câu một nhóm chủ đề (một màu) khác nhau.
  const samples: ProSample[] = [];
  for (const level of ["junior", "mid", "senior"] as const) {
    for (const card of deck) {
      if (card.access === "free" || card.max || card.level !== level) continue;
      const look = groupLook(card.topic);
      if (samples.some((item) => item.cover === look.cover)) continue;
      samples.push({ title: card.title, level, href: card.href, topic: card.topic, ...look });
      if (samples.filter((item) => item.level === level).length === 2) break;
    }
  }
  return (
    <PlansCompare locale={lang} title={TEXT[lang].heading} lead={TEXT[lang].lead} free={free} pro={deck.length - free - max} max={max} initialPlans={pricing?.plans ?? null} initialDeals={pricing?.deals} offers={bannerOffers(banners)} proof={proof} samples={samples} notebooks={<><NotebookBlock locale={lang} from={notebookFrom === null ? null : formatVnd(notebookFrom)} /><CourseBlock locale={lang} launched={course !== null} priceVnd={course?.priceVnd ?? null} /></>}>
      <ProReferralLine locale={lang} />
    </PlansCompare>
  );
}
