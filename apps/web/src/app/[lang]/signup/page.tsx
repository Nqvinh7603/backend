import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AuthScreen, LegalNote, SwitchLink } from "@/features/auth/auth-screen";
import { SignupForm } from "@/features/auth/signup-form";
import { authStrings } from "@/features/auth/strings";
import { ReferralBanner } from "@/features/referral/referral-banner";
import { isLocale, localePath } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/signup">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: authStrings(lang).signup.title, robots: { index: false } } : {};
}

export default async function SignupPage({ params }: PageProps<"/[lang]/signup">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = authStrings(lang);
  return (
    <AuthScreen
      locale={lang}
      title={text.signup.title}
      lead={text.signup.lead}
      footer={<SwitchLink text={text.signup.switchText} link={text.signup.switchLink} href={localePath(lang, "/login/")} />}
      note={<LegalNote locale={lang} />}
    >
      <Suspense fallback={null}>
        <ReferralBanner locale={lang} />
      </Suspense>
      <SignupForm locale={lang} />
    </AuthScreen>
  );
}
