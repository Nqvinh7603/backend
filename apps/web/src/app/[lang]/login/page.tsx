import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AuthError } from "@/features/auth/auth-error";
import { AuthScreen } from "@/features/auth/auth-screen";
import { LockedNotice } from "@/features/auth/locked-notice";
import { LoginForm } from "@/features/auth/login-form";
import { authStrings } from "@/features/auth/strings";
import { isLocale, localePath } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/login">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: authStrings(lang).login.title, robots: { index: false } } : {};
}

export default async function LoginPage({ params }: PageProps<"/[lang]/login">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = authStrings(lang);
  return (
    <AuthScreen
      locale={lang}
      title={text.login.title}
      lead={text.login.lead}
      withTrace
      footer={
        <>
          {text.login.switchText}{" "}
          <Link href={localePath(lang, "/signup/")} className="font-semibold text-primary underline-offset-4 hover:underline">
            {text.login.switchLink}
          </Link>
        </>
      }
    >
      <Suspense>
        <div className="flex flex-col gap-4 empty:hidden">
          <LockedNotice text={text.locked} />
          <AuthError messages={text.errors} />
        </div>
        <LoginForm locale={lang} />
      </Suspense>
    </AuthScreen>
  );
}
