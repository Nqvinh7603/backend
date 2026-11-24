import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AuthScreen } from "@/features/auth/auth-screen";
import { ForgotPasswordForm } from "@/features/auth/password-reset-forms";
import { authStrings } from "@/features/auth/strings";
import { isLocale, localePath } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/forgot-password">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: authStrings(lang).forgot.title, robots: { index: false } } : {};
}

export default async function ForgotPasswordPage({ params }: PageProps<"/[lang]/forgot-password">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = authStrings(lang);
  return (
    <AuthScreen
      locale={lang}
      title={text.forgot.title}
      lead={text.forgot.lead}
      footer={
        <Link href={localePath(lang, "/login/")} className="inline-flex h-9 items-center gap-1.5 font-medium text-foreground underline-offset-4 hover:underline">
          <ArrowLeft className="size-4" />
          {text.forgot.back}
        </Link>
      }
    >
      <Suspense>
        <ForgotPasswordForm locale={lang} />
      </Suspense>
    </AuthScreen>
  );
}
