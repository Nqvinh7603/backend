import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { InviteAccept } from "@/features/admin/invite-accept";
import { adminStrings } from "@/features/admin/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/invite/[token]">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: adminStrings(lang).invite.title, robots: { index: false } } : {};
}

// Token chỉ biết lúc người dùng mở link, nên trang này dựng khi có request (không prerender, chấp nhận chờ).
export const instant = false;

export default function InvitePage({ params }: PageProps<"/[lang]/invite/[token]">) {
  return (
    <div className="px-4 py-8 sm:px-6">
      <Suspense>
        <InviteContent params={params} />
      </Suspense>
    </div>
  );
}

async function InviteContent({ params }: { params: PageProps<"/[lang]/invite/[token]">["params"] }) {
  const { lang, token } = await params;
  if (!isLocale(lang)) notFound();
  return <InviteAccept locale={lang} token={token} />;
}
