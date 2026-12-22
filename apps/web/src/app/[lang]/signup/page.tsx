import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AuthScreen, LegalNote, SwitchLink } from "@/features/auth/auth-screen";
import { authModeHref, giftInNext } from "@/features/auth/login-mode";
import { nextCopy } from "@/features/auth/server/next-copy";
import { SignupForm } from "@/features/auth/signup-form";
import { authStrings } from "@/features/auth/strings";
import { ReferralBanner } from "@/features/referral/referral-banner";
import { isLocale, localePath, type Locale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/signup">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: authStrings(lang).signup.title, robots: { index: false } } : {};
}

// Có ?next= thì tiêu đề nói đúng thứ khách sắp mở, như /login/ (features/auth/next-intent.ts); đọc searchParams là phần động
// nên nằm trong Suspense, vỏ trang vẫn dựng sẵn.
export default async function SignupPage({ params, searchParams }: PageProps<"/[lang]/signup">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <Suspense>
      <SignupByQuery lang={lang} searchParams={searchParams} />
    </Suspense>
  );
}

async function SignupByQuery({ lang, searchParams }: { lang: Locale; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { next } = await searchParams;
  const text = authStrings(lang);
  const gift = giftInNext(next);
  const copy = gift ? { title: text.signup.giftTitle, lead: text.signup.giftLead(gift) } : await nextCopy(lang, next);
  return (
    <AuthScreen
      locale={lang}
      title={copy?.title ?? text.signup.title}
      lead={copy?.lead ?? text.signup.lead}
      footer={<SwitchLink text={text.signup.switchText} link={text.signup.switchLink} href={next ? authModeHref(localePath(lang, "/login/"), "login", next) : localePath(lang, "/login/")} />}
      note={<LegalNote locale={lang} />}
    >
      <Suspense fallback={null}>
        <ReferralBanner locale={lang} />
      </Suspense>
      <SignupForm locale={lang} />
    </AuthScreen>
  );
}
