import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/page-header";
import { InvitePanel } from "@/features/referral/invite-panel";
import { referralStrings } from "@/features/referral/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/me/invite">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: referralStrings(lang).title, robots: { index: false, follow: false } } : {};
}

// Dưới /me nên đã cần đăng nhập (proxy.ts). Link mời riêng: bạn bè đăng ký qua đó và học 5 câu trong 2 ngày thì cả hai được +7 ngày Pro.
export default async function InvitePage({ params }: PageProps<"/[lang]/me/invite">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = referralStrings(lang);
  return (
    <PageBody className="max-w-[48rem]">
      <PageHeader title={text.title} lead={text.lead} />
      <InvitePanel locale={lang} />
    </PageBody>
  );
}
