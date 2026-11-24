"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { otherLocale, type Locale } from "@/lib/i18n";
import { stripLocale } from "./nav";

// Cùng trang ở ngôn ngữ kia: tiếng Việt ở gốc, tiếng Anh dưới /en.
export function LanguageSwitch({ locale, label }: { locale: Locale; label: string }) {
  const path = stripLocale(usePathname());
  const target = otherLocale(locale);
  const href = target === "vi" ? path : `/en${path === "/" ? "/" : path}`;
  return (
    <Link href={href} hrefLang={target} lang={target} aria-label={label} className="flex h-10 items-center rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-item-hover hover:text-foreground">
      {target.toUpperCase()}
    </Link>
  );
}
