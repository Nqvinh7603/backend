import { ArrowRight, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { previewStrings } from "./strings";

// Khối mời đăng ký trong bản xem trước: đăng ký / đăng nhập xong quay lại đúng trang này (?next=, proxy kiểm safeNext).
// path: URL chuẩn của trang, không có /en, có dấu / cuối.
export function PreviewCta({ locale, path, title, body, className }: { locale: Locale; path: string; title: string; body: string; className?: string }) {
  const text = previewStrings(locale);
  const next = encodeURIComponent(localePath(locale, path));
  return (
    <section aria-labelledby="preview-cta" className={cn("border border-border bg-card p-5 sm:p-6", className)}>
      <h2 id="preview-cta" className="flex items-center gap-2 text-subhead text-foreground">
        <LockKeyhole className="size-4 shrink-0 text-primary" aria-hidden="true" />
        {title}
      </h2>
      <p className="mt-1.5 max-w-prose text-ui text-muted-foreground">{body}</p>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button asChild>
          <Link href={`${localePath(locale, "/signup/")}?next=${next}`} prefetch={false}>
            {text.signup}
            <ArrowRight data-icon="inline-end" />
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={`${localePath(locale, "/login/")}?next=${next}`} prefetch={false}>
            {text.login}
          </Link>
        </Button>
      </div>
    </section>
  );
}

// Code mẫu / SQL ban đầu: khối chữ đơn cách, cuộn ngang khi dòng dài.
export function CodeBlock({ label, code, language }: { label: string; code: string; language: "java" | "sql" }) {
  return (
    <figure className="mt-8 min-w-0">
      <figcaption className="text-ui font-semibold text-foreground">{label}</figcaption>
      <pre className="scrollbar-clean mt-2 max-h-[28rem] overflow-auto border border-border bg-terminal px-4 py-3 font-mono text-meta leading-6 text-slate-200" data-language={language}>
        <code>{code.replace(/\s+$/, "")}</code>
      </pre>
    </figure>
  );
}

export function LinkList({ title, items }: { title: string; items: { title: string; href: string }[] }) {
  if (!items.length) return null;
  return (
    <section className="mt-8">
      <h2 className="text-ui font-semibold text-foreground">{title}</h2>
      <ul className="mt-2 border-t border-border">
        {items.map((item) => (
          <li key={item.href} className="border-b border-border">
            <Link href={item.href} prefetch={false} className="group flex min-h-11 items-center justify-between gap-4 py-2.5 text-ui text-foreground transition-colors hover:bg-item-hover hover:text-primary sm:px-2">
              <span className="min-w-0">{item.title}</span>
              <ArrowRight className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
