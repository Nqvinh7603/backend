import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AuthError } from "@/features/auth/auth-error";
import { AuthScreen, LegalNote, SwitchLink } from "@/features/auth/auth-screen";
import { LockedNotice } from "@/features/auth/locked-notice";
import { LoginForm } from "@/features/auth/login-form";
import { authMode, authModeHref, giftInNext } from "@/features/auth/login-mode";
import { nextCopy } from "@/features/auth/server/next-copy";
import { SignupForm } from "@/features/auth/signup-form";
import { authStrings } from "@/features/auth/strings";
import { VerifiedNotice } from "@/features/auth/verified-notice";
import { isLocale, localePath, type Locale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/login">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: authStrings(lang).login.title, robots: { index: false } } : {};
}

// /login có hai chế độ (features/auth/login-mode.ts): khách bị chặn ở trang cần đăng nhập (?next=) gặp đăng ký trước,
// link "Đã có tài khoản? Đăng nhập" ngay dưới câu dẫn để người có tài khoản chuyển một chạm, next giữ nguyên.
// Cache Components: đọc searchParams là phần động, nên nằm trong Suspense; vỏ trang vẫn dựng sẵn.
export default async function LoginPage({ params, searchParams }: PageProps<"/[lang]/login">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <Suspense>
      <LoginByQuery lang={lang} searchParams={searchParams} />
    </Suspense>
  );
}

type Query = Record<string, string | string[] | undefined>;

async function LoginByQuery({ lang, searchParams }: { lang: Locale; searchParams: Promise<Query> }) {
  const query = await searchParams;
  const text = authStrings(lang);
  const mode = authMode(query);
  const loginPath = localePath(lang, "/login/");
  const hasNext = authMode({ next: query.next }) === "signup";
  const gift = giftInNext(query.next);
  // Nói đúng thứ khách sắp mở (features/auth/next-intent.ts); đích lạ thì câu chung như cũ. Mã tặng Pro được ưu tiên.
  const copy = gift ? null : await nextCopy(lang, query.next);

  if (mode === "signup") {
    return (
      <AuthScreen locale={lang} title={gift ? text.signup.giftTitle : (copy?.title ?? text.signup.freeTitle)} lead={gift ? text.signup.giftLead(gift) : copy ? copy.lead : hasNext ? text.signup.lockedLead : text.signup.lead} note={<LegalNote locale={lang} />}>
        <p className="mb-5 text-ui text-muted-foreground">
          <SwitchLink text={text.signup.switchText} link={text.signup.switchLink} href={authModeHref(loginPath, "login", query.next)} />
        </p>
        <Suspense>
          <div className="mb-5 flex flex-col gap-4 empty:hidden">
            <AuthError messages={text.errors} />
          </div>
        </Suspense>
        <SignupForm locale={lang} />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen
      locale={lang}
      title={text.login.title}
      lead={gift ? text.giftLogin(gift) : text.login.lead}
      footer={<SwitchLink text={text.login.switchText} link={text.login.switchLink} href={hasNext ? authModeHref(loginPath, "signup", query.next) : localePath(lang, "/signup/")} />}
      note={<LegalNote locale={lang} />}
    >
      <Suspense>
        <div className="mb-6 flex flex-col gap-4 empty:hidden">
          <VerifiedNotice message={text.verified} />
          {!gift && <LockedNotice text={copy?.login ?? text.locked} />}
          <AuthError messages={text.errors} />
        </div>
        <LoginForm locale={lang} />
      </Suspense>
    </AuthScreen>
  );
}
