import Link from "next/link";
import type { ReactNode } from "react";
import { BrandBadge } from "@/features/brand/logo";
import { localePath, type Locale } from "@/lib/i18n";
import { authStrings } from "./strings";

// Khung chung của màn xác thực (phương án A): một cột giữa trang, logo, tiêu đề, câu dẫn, form.
// `withTrace`: dưới form là trace của chính luồng đăng nhập với một gói tin chạy qua (khoảnh khắc chuyển động của màn).
export function AuthScreen({ locale, title, lead, children, footer, withTrace = false }: { locale: Locale; title: string; lead: string; children: ReactNode; footer?: ReactNode; withTrace?: boolean }) {
  const text = authStrings(locale);
  return (
    <div className="flex min-h-[calc(100dvh-3.5rem)] justify-center px-4 py-10 sm:py-14">
      <div className="w-full max-w-[26rem]">
        <Link href={localePath(locale, "/")} aria-label="Sổ ôn Backend" className="inline-flex">
          <BrandBadge />
        </Link>
        <h1 className="mt-6 text-[30px] leading-9 font-bold tracking-[-0.025em] text-foreground">{title}</h1>
        <p className="mt-2 text-[16px] leading-7 text-muted-foreground">{lead}</p>
        <div className="mt-7">{children}</div>
        {footer && <div className="mt-6 text-[15px] text-muted-foreground">{footer}</div>}
        {withTrace && (
          <figure className="mt-12 border-t border-border pt-5" aria-label={text.flow.label}>
            <figcaption className="text-[14px] font-medium text-foreground">{text.flow.label}</figcaption>
            <ol className="relative mt-4 grid grid-cols-4 text-center text-[13px] leading-4 text-muted-foreground">
              <span className="absolute top-[13px] right-[12.5%] left-[12.5%] h-px bg-border-strong" aria-hidden="true" />
              {text.flow.steps.map((step) => (
                <li key={step} className="relative flex flex-col items-center gap-2 px-1">
                  <span className="size-[27px] border border-border-strong bg-background" aria-hidden="true" />
                  {step}
                </li>
              ))}
              <span className="auth-packet absolute top-[9px] left-[12.5%] z-10 size-[9px] bg-primary" aria-hidden="true" />
            </ol>
            <p className="mt-4 text-[14px] leading-6 text-muted-foreground">{text.flow.body}</p>
          </figure>
        )}
        {withTrace && <p className="mt-6 text-[13px] leading-5 text-muted-foreground">{text.terms}</p>}
      </div>
    </div>
  );
}

export function OrDivider({ label }: { label: string }) {
  return (
    <div className="my-6 flex items-center gap-3" aria-hidden="true">
      <span className="h-px flex-1 bg-border-strong" />
      <span className="text-[13px] text-muted-foreground">{label}</span>
      <span className="h-px flex-1 bg-border-strong" />
    </div>
  );
}
