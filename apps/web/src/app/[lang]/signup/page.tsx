import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AuthScreen } from "@/features/auth/auth-screen";
import { authStrings } from "@/features/auth/strings";
import { getPosts } from "@/features/posts/server/content";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/signup">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: authStrings(lang).signup.title, robots: { index: false } } : {};
}

export default async function SignupPage({ params }: PageProps<"/[lang]/signup">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <AuthScreen locale={lang} mode="signup" postCount={(await getPosts(lang)).length} />;
}
