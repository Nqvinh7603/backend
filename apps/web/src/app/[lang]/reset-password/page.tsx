import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AuthScreen } from "@/features/auth/auth-screen";
import { ResetPasswordForm } from "@/features/auth/password-reset-forms";
import { authStrings } from "@/features/auth/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/reset-password">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: authStrings(lang).reset.title, robots: { index: false } } : {};
}

export default async function ResetPasswordPage({ params }: PageProps<"/[lang]/reset-password">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = authStrings(lang);
  return (
    <AuthScreen locale={lang} title={text.reset.title} lead={text.reset.lead}>
      <Suspense>
        <ResetPasswordForm locale={lang} />
      </Suspense>
    </AuthScreen>
  );
}
