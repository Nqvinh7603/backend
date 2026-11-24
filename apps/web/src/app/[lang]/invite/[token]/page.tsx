import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { InviteAccept } from "@/features/admin/invite-accept";
import { adminStrings } from "@/features/admin/strings";
import { AuthScreen } from "@/features/auth/auth-screen";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/invite/[token]">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: adminStrings(lang).invite.title, robots: { index: false } } : {};
}

// Token chỉ biết lúc người dùng mở link, nên trang này dựng khi có request (không prerender, chấp nhận chờ).
export const instant = false;

export default function InvitePage({ params }: PageProps<"/[lang]/invite/[token]">) {
  return (
    <Suspense>
      <InviteContent params={params} />
    </Suspense>
  );
}

async function InviteContent({ params }: { params: PageProps<"/[lang]/invite/[token]">["params"] }) {
  const { lang, token } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <AuthScreen locale={lang}>
      <InviteAccept locale={lang} token={token} />
    </AuthScreen>
  );
}
