import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WelcomeStep } from "@/features/activation/welcome-step";
import { welcomeStrings } from "@/features/activation/welcome-strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/welcome">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: welcomeStrings(lang).meta, robots: { index: false } } : {};
}

// Bước chào mừng sau đăng ký (proxy đưa người mới tới đây khi họ đăng ký từ trang chủ, không có trang nào để quay về).
// Cần đăng nhập (GATED_PREFIXES), không lập chỉ mục.
export default async function WelcomePage({ params }: PageProps<"/[lang]/welcome">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <div className="px-4 py-10 sm:px-6 sm:py-14">
      <WelcomeStep locale={lang} />
    </div>
  );
}
