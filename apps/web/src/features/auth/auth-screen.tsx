import Link from "next/link";
import { Suspense } from "react";
import { BrandBadge } from "@/features/brand/logo";
import { localePath, type Locale } from "@/lib/i18n";
import { AuthError } from "./auth-error";
import { GoogleButton } from "./google-button";
import { LockedNotice } from "./locked-notice";
import { authStrings } from "./strings";

// Màn đăng nhập / đăng ký (phương án A): một cột giữa trang, dưới nút là trace của chính luồng đăng nhập
// (trình duyệt → Google → API → phiên) với một gói tin chạy qua. Chỉ có Google nên đăng ký và đăng nhập cùng một nút.
export function AuthScreen({ locale, mode }: { locale: Locale; mode: "login" | "signup" }) {
  const text = authStrings(locale);
  const copy = text[mode];
  const other = mode === "login" ? "/signup/" : "/login/";

  return (
    <div className="flex min-h-[calc(100dvh-3.5rem)] justify-center px-4 py-12 sm:items-center sm:py-16">
      <div className="w-full max-w-[26rem]">
        <BrandBadge />
        <h1 className="mt-6 text-[30px] leading-9 font-bold tracking-[-0.025em] text-foreground">{copy.title}</h1>
        <p className="mt-2 text-[16px] leading-7 text-muted-foreground">{copy.lead}</p>
        <div className="mt-7 flex flex-col gap-4">
          <Suspense>
            <LockedNotice text={text.locked} />
            <AuthError messages={text.errors} />
            <GoogleButton label={text.google} />
          </Suspense>
        </div>
        <p className="mt-5 text-[15px] text-muted-foreground">
          {copy.switchText}{" "}
          <Link href={localePath(locale, other)} className="font-semibold text-primary underline-offset-4 hover:underline">
            {copy.switchLink}
          </Link>
        </p>

        <figure className="mt-12 border-t border-border pt-5" aria-label={text.flow.label}>
          <figcaption className="text-[14px] font-medium text-foreground">{text.flow.label}</figcaption>
          <ol className="relative mt-4 grid grid-cols-4 text-center text-[13px] text-muted-foreground">
            <span className="absolute top-[13px] right-[12.5%] left-[12.5%] h-px bg-border-strong" aria-hidden="true" />
            <span className="auth-packet absolute top-[9px] left-[12.5%] z-10 size-[9px] bg-primary" aria-hidden="true" />
            {text.flow.steps.map((step) => (
              <li key={step} className="relative flex flex-col items-center gap-2">
                <span className="size-[27px] border border-border-strong bg-background" aria-hidden="true" />
                {step}
              </li>
            ))}
          </ol>
          <p className="mt-4 text-[14px] leading-6 text-muted-foreground">{text.flow.body}</p>
        </figure>
        <p className="mt-6 text-[13px] leading-5 text-muted-foreground">{text.terms}</p>
      </div>
    </div>
  );
}
