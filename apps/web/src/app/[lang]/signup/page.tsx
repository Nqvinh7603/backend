import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AuthScreen } from "@/features/auth/auth-screen";
import { SignupForm } from "@/features/auth/signup-form";
import { authStrings } from "@/features/auth/strings";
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
      withTrace
      footer={
        <>
          {text.signup.switchText}{" "}
          <Link href={localePath(lang, "/login/")} className="font-semibold text-primary underline-offset-4 hover:underline">
            {text.signup.switchLink}
          </Link>
        </>
      }
    >
      <SignupForm locale={lang} />
    </AuthScreen>
  );
}
