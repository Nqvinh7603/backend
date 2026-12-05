"use client";

import { Checkbox } from "@/components/ui/checkbox";
import type { Locale } from "@/lib/i18n";
import { accountStrings } from "./strings";

// Ô "Nhận email khi có bài mới": mặc định bỏ trống (đồng ý phải là hành động chủ động). Dùng ở đăng ký, nhận lời mời và /me.
// kind "marketing": ô đồng ý nhận email ưu đãi + bài mới (màn đăng ký, nhận lời mời); "newsletter": chỉ bài mới (/me).
export function NewsletterOptIn({ locale, id, checked, disabled, onChange, kind = "newsletter" }: { locale: Locale; id: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void; kind?: "newsletter" | "marketing" }) {
  const strings = accountStrings(locale);
  const text = kind === "marketing" ? strings.marketing : strings;
  return (
    <div className="flex items-start gap-3">
      <Checkbox id={id} checked={checked} disabled={disabled} onCheckedChange={(value) => onChange(value === true)} aria-describedby={`${id}-hint`} className="mt-0.5" />
      <div className="flex flex-col gap-0.5 text-left">
        <label htmlFor={id} className="cursor-pointer text-ui leading-6 font-medium text-foreground">
          {text.optIn}
        </label>
        <p id={`${id}-hint`} className="text-sm leading-5 text-muted-foreground">
          {text.optInHint}
        </p>
      </div>
    </div>
  );
}

// Tham số cho /api/auth/login (Google): Spring Boot nhớ trong phiên và bật bản tin sau khi đăng nhập xong.
export function optInQuery(checked: boolean, locale: Locale) {
  return checked ? `notify=1&locale=${locale}` : "";
}
