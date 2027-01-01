import "./course.css";
import { ArrowRight } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { formatVnd } from "@/features/pro/types";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { courseContent } from "./catalog";
import type { CourseLogo } from "./catalog/types";
import { DIFFS } from "./diff-demo-data";
import type { CourseSlug } from "./gate";
import { courseStrings } from "./strings";
import { balanceOf, ledgerSum, OPENING, walletReducer, type Account } from "./wallet-demo";

// Nền của hình: màu công nghệ của khoá (tint), rất nhạt. Thẻ ở danh sách và dải đầu trang khoá dùng chung nên hai nơi khớp nhau.
export function CourseMat({ slug, locale, className, children }: { slug: CourseSlug; locale: Locale; className?: string; children: ReactNode }) {
  return (
    <div className={cn("course-mat", className)} style={{ "--tech": courseContent(slug, locale).tint } as CSSProperties}>
      {children}
    </div>
  );
}

// Hình trên thẻ khoá học: bản đứng yên của hình bấm được ở trang khoá, vẽ từ cùng dữ liệu. Trang trí nên trình đọc màn hình bỏ qua.
export function CoursePicture({ slug, locale, className, children }: { slug: CourseSlug; locale: Locale; className?: string; children?: ReactNode }) {
  return (
    <CourseMat slug={slug} locale={locale} className={className}>
      {children}
      <div className="course-shot" aria-hidden="true">
        {slug === "ewallet" ? <WalletShot locale={locale} /> : <DiffShot slug={slug} locale={locale} />}
      </div>
    </CourseMat>
  );
}

function DiffShot({ slug, locale }: { slug: Exclude<CourseSlug, "ewallet">; locale: Locale }) {
  const { text, lines } = DIFFS[slug];
  return (
    <>
      <p className="border-b border-border px-3 py-2.5 text-meta font-medium text-pretty text-foreground">{text[locale].tab}</p>
      <div className="overflow-hidden py-2 font-mono text-meta leading-6 text-foreground">
        {lines.map((line) => (
          <p key={line.code} className={cn("px-3 whitespace-pre", line.sign === "+" && "bg-success/10", line.sign === "-" && "bg-destructive/10")}>
            <span className="mr-1.5 text-muted-foreground">{line.sign}</span>
            {line.code}
          </p>
        ))}
      </div>
    </>
  );
}

const AFTER_TRANSFER = walletReducer(OPENING, { type: "transfer" });

function WalletShot({ locale }: { locale: Locale }) {
  const t = courseStrings(locale).demo;
  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_1rem_minmax(0,1fr)] items-center gap-2 p-3">
        <WalletAccount account="lan" name={t.names.lan} />
        <ArrowRight className="size-4 text-muted-foreground" />
        <WalletAccount account="minh" name={t.names.minh} />
      </div>
      <div className="border-t border-border px-3 pt-2 pb-1 text-meta">
        <p className="font-medium text-muted-foreground">{t.ledger}</p>
        {AFTER_TRANSFER.entries.map((entry) => (
          <p key={entry.id} className="flex h-7 items-center justify-between gap-3 border-b border-border font-mono text-foreground">
            <span>{t.names[entry.account]}</span>
            <span>{`${entry.amount > 0 ? "+" : "−"}${formatVnd(Math.abs(entry.amount))}`}</span>
          </p>
        ))}
        <p className="flex h-8 items-center justify-between gap-3">
          <span className="text-muted-foreground">{t.sum}</span>
          <span className="font-semibold text-foreground tabular-nums">{formatVnd(ledgerSum(AFTER_TRANSFER))}</span>
        </p>
      </div>
    </>
  );
}

function WalletAccount({ account, name }: { account: Account; name: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-muted px-3 py-2">
      <p className="text-meta text-muted-foreground">{name}</p>
      <p className="truncate text-item text-foreground tabular-nums">{formatVnd(balanceOf(AFTER_TRANSFER, account))}</p>
    </div>
  );
}

// Các công nghệ trong khoá, mỗi logo một lần.
export function CourseLogos({ logos, className }: { logos: CourseLogo[]; className?: string }) {
  const unique = logos.filter((logo, index) => logos.findIndex((item) => item.file === logo.file) === index);
  return (
    <ul className={cn("course-logos flex flex-wrap", className)}>
      {unique.map((logo) => (
        <li key={logo.file} className="course-logo" title={logo.label}>
          {/* eslint-disable-next-line @next/next/no-img-element -- logo SVG tĩnh, không cần next/image */}
          <img src={`/icons/logos/${logo.file}.svg`} alt={logo.label} width={22} height={22} />
        </li>
      ))}
    </ul>
  );
}
