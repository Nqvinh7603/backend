import Link from "next/link";
import { Suspense } from "react";
import { BrandBadge } from "@/features/brand/logo";
import { getPosts } from "@/features/posts/server/content";
import { stages } from "@/features/roadmap/stages";
import { getStrings, localePath, type Locale } from "@/lib/i18n";
import { AuthError } from "./auth-error";
import { GoogleMark } from "./google-mark";
import { authStrings } from "./strings";

const SIMULATION_COUNT = 12;

// Màn đăng nhập / đăng ký (bố cục B của evon form.md): form trái, khối navy phải với số liệu thật của site.
// Chỉ có Google nên đăng ký và đăng nhập là cùng một nút; khác nhau ở câu chữ.
export async function AuthScreen({ locale, mode }: { locale: Locale; mode: "login" | "signup" }) {
  const text = authStrings(locale);
  const copy = text[mode];
  const siteTitle = getStrings(locale).siteTitle;
  const postCount = (await getPosts(locale)).length;
  const other = mode === "login" ? "/signup/" : "/login/";

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] items-center px-4 py-10 sm:px-6">
      <div className="mx-auto grid w-full max-w-5xl overflow-hidden rounded-3xl bg-card shadow-card ring-1 ring-black/3 lg:grid-cols-2 dark:ring-white/10">
        <div className="flex flex-col justify-center p-6 sm:p-10">
          <div className="flex items-center gap-2.5 font-semibold text-foreground">
            <BrandBadge />
            {siteTitle}
          </div>
          <h1 className="mt-8 text-[28px] leading-9 font-extrabold tracking-tight text-foreground">{copy.title}</h1>
          <p className="mt-2 text-base leading-[26px] text-muted-foreground">{copy.lead}</p>
          <div className="mt-6 flex flex-col gap-4">
            <Suspense>
              <AuthError messages={text.errors} />
            </Suspense>
            <a href="/api/auth/login" className="flex h-12 items-center justify-center gap-3 rounded-xl border border-border-strong bg-card text-[15px] font-semibold text-foreground transition-colors hover:bg-item-hover">
              <GoogleMark className="size-5" />
              {text.google}
            </a>
          </div>
          <p className="mt-6 text-sm text-muted-foreground">
            {copy.switchText}{" "}
            <Link href={localePath(locale, other)} className="font-semibold text-primary hover:underline">
              {copy.switchLink}
            </Link>
          </p>
          <p className="mt-8 text-xs leading-5 text-muted-foreground">{text.terms}</p>
        </div>
        <aside className="relative hidden overflow-hidden bg-[linear-gradient(150deg,#1e3a8a,#1d4ed8_60%,#2563eb)] p-10 text-white lg:flex lg:flex-col lg:justify-between">
          <svg className="absolute inset-0 size-full opacity-[0.12]" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <g fill="none" stroke="white" strokeWidth="1.2">
              <path d="M40 80 L150 50 L240 110 L150 190 Z M240 110 L350 70 M240 110 L330 220 L240 320 L150 190 M240 320 L120 400 L250 460 L330 220" />
            </g>
            <g fill="white">
              {[[40, 80], [150, 50], [240, 110], [150, 190], [350, 70], [330, 220], [240, 320], [120, 400], [250, 460]].map(([x, y]) => (
                <circle key={`${x}-${y}`} cx={x} cy={y} r="5" />
              ))}
            </g>
          </svg>
          <h2 className="relative max-w-xs text-2xl leading-8 font-bold">{text.panel.title}</h2>
          <dl className="relative grid grid-cols-3 gap-4">
            {[
              [postCount, text.panel.posts],
              [stages.length, text.panel.stages],
              [SIMULATION_COUNT, text.panel.simulations],
            ].map(([value, label]) => (
              <div key={String(label)}>
                <dd className="text-3xl font-black tabular-nums">{value}</dd>
                <dt className="mt-1 text-sm text-white/75">{label}</dt>
              </div>
            ))}
          </dl>
          <p className="relative border-l-2 border-white/40 pl-4 text-sm leading-6 text-white/85">{text.panel.quote}</p>
        </aside>
      </div>
    </div>
  );
}
