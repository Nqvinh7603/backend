import { Check } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { BrandBadge } from "@/features/brand/logo";
import { TechMark, techStyle, type TechArtId } from "@/features/interview/tech-logo";
import { LEGAL_PATHS, legalLabels } from "@/features/legal/content";
import { localePath, type Locale } from "@/lib/i18n";
import { authStrings } from "./strings";

// Tám công nghệ có nhiều câu hỏi, cùng bộ logo với ô chủ đề ở trang Phỏng vấn.
const STACK: TechArtId[] = ["java", "spring", "database", "memory", "distributed", "devops", "kubernetes", "cloud"];

// Khung chung của màn xác thực: form một cột giữa vùng phải; từ lg có thêm một dải thương hiệu tĩnh bên trái
// (logo, tên site, một câu giá trị, ba lợi ích, tám logo công nghệ). Không sơ đồ, không số liệu, không chuyển động.
// Dưới lg chỉ còn form, logo nằm trên tiêu đề.
export function AuthScreen({ locale, title, lead, children, footer, note }: { locale: Locale; title?: string; lead?: string; children: ReactNode; footer?: ReactNode; note?: ReactNode }) {
  const text = authStrings(locale);
  return (
    <div className="grid min-h-[calc(100dvh-3.5rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <aside className="hidden border-r border-border bg-muted lg:flex lg:flex-col lg:justify-between lg:px-12 lg:py-12 xl:px-16">
        <div className="max-w-[28rem]">
          <Link href={localePath(locale, "/")} className="inline-flex items-center gap-3 text-item font-bold tracking-tight text-foreground">
            <BrandBadge />
            {text.brand.name}
          </Link>
          <p className="mt-14 text-title-sm sm:text-title text-balance text-foreground">{text.brand.value}</p>
          <ul className="mt-8 flex flex-col gap-4">
            {text.brand.benefits.map((benefit) => (
              <li key={benefit} className="flex items-start gap-3 text-lead text-muted-foreground">
                <Check className="mt-1.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                {benefit}
              </li>
            ))}
          </ul>
          <ul aria-hidden="true" className="mt-12 grid max-w-[22rem] grid-cols-4 gap-3">
            {STACK.map((art) => (
              <li key={art} style={techStyle(art)} className="flex aspect-square items-center justify-center rounded-2xl border border-[color-mix(in_srgb,var(--tech)_22%,#fff)] bg-[color-mix(in_srgb,var(--tech)_8%,#fff)] dark:border-transparent dark:bg-[#f1f4f9]">
                <TechMark art={art} className="size-9" />
              </li>
            ))}
          </ul>
        </div>
        <p className="mt-10 text-meta text-muted-foreground">{text.brand.copyright}</p>
      </aside>

      <div className="flex justify-center px-4 py-6 sm:py-14 lg:items-center lg:py-12">
        <div className="w-full max-w-[26rem]">
          <Link href={localePath(locale, "/")} aria-label={text.brand.name} className="mb-4 inline-flex sm:mb-6 lg:hidden">
            <BrandBadge />
          </Link>
          {title && <h1 className="text-title-sm text-balance sm:text-title text-foreground">{title}</h1>}
          {lead && <p className="mt-2 text-lead text-pretty text-muted-foreground">{lead}</p>}
          <div className={title ? "mt-6 sm:mt-8" : undefined}>{children}</div>
          {footer && <div className="mt-8 text-ui text-muted-foreground">{footer}</div>}
          {note && <p className="mt-6 text-meta leading-5 text-muted-foreground">{note}</p>}
        </div>
      </div>
    </div>
  );
}

export function OrDivider({ label }: { label: string }) {
  return (
    <div className="my-6 flex items-center gap-3" aria-hidden="true">
      <span className="h-px flex-1 bg-border-strong" />
      <span className="text-meta text-muted-foreground">{label}</span>
      <span className="h-px flex-1 bg-border-strong" />
    </div>
  );
}

// Dòng cuối màn: "Chưa có tài khoản? Tạo tài khoản".
export function SwitchLink({ text, link, href }: { text: string; link: string; href: string }) {
  return (
    <>
      {text}{" "}
      <Link href={href} className="font-semibold text-primary underline-offset-4 hover:underline">
        {link}
      </Link>
    </>
  );
}

// Dòng nhỏ cuối màn đăng nhập / đăng ký: tài khoản dùng vào việc gì, rồi link Điều khoản và Quyền riêng tư.
// Đăng nhập Google lần đầu cũng tạo tài khoản, nên màn đăng nhập dùng cùng câu.
export function LegalNote({ locale }: { locale: Locale }) {
  const labels = legalLabels(locale);
  const [before, between, after] = labels.consent;
  const link = "font-medium text-foreground underline underline-offset-4 hover:text-primary";
  return (
    <>
      {authStrings(locale).terms} {before}
      <Link href={localePath(locale, LEGAL_PATHS.terms)} className={link}>
        {labels.terms}
      </Link>
      {between}
      <Link href={localePath(locale, LEGAL_PATHS.privacy)} className={link}>
        {labels.privacy}
      </Link>
      {after}
    </>
  );
}
