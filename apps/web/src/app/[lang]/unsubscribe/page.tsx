import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { accountStrings } from "@/features/account/strings";
import { UnsubscribeScreen } from "@/features/account/unsubscribe-screen";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/unsubscribe">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: accountStrings(lang).unsubscribe.title, robots: { index: false } } : {};
}

// Mở từ link trong email bản tin (?token=…), không cần đăng nhập.
export default async function UnsubscribePage({ params }: PageProps<"/[lang]/unsubscribe">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <div className="px-4 py-8 sm:px-6">
      {/* useSearchParams cần ranh giới Suspense riêng. */}
      <Suspense>
        <UnsubscribeScreen locale={lang} />
      </Suspense>
    </div>
  );
}
