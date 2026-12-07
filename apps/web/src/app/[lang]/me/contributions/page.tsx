import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { MyContributions } from "@/features/contribute/my-contributions";
import { contributeStrings, NEW_CONTRIBUTION_PATH } from "@/features/contribute/strings";
import { isLocale, localePath } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/me/contributions">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: contributeStrings(lang).mine, robots: { index: false, follow: false } } : {};
}

// Dưới /me nên đã cần đăng nhập (proxy.ts). Đóng góp của tôi: trạng thái từng đóng góp đã gửi.
export default async function MyContributionsPage({ params }: PageProps<"/[lang]/me/contributions">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = contributeStrings(lang);
  return (
    <PageBody className="max-w-[48rem]">
      <PageHeader title={text.mine} lead={text.mineLead}>
        <Button asChild className="mt-5 h-11 md:h-10">
          <Link href={localePath(lang, NEW_CONTRIBUTION_PATH)}>
            <Plus />
            {text.newButton}
          </Link>
        </Button>
      </PageHeader>
      <div className="mt-8">
        <MyContributions locale={lang} />
      </div>
    </PageBody>
  );
}
