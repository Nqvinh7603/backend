"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { localePath, type Locale } from "@/lib/i18n";

const strings = {
  vi: {
    code: "404",
    title: "Không tìm thấy trang này",
    lead: "Link có thể đã đổi hoặc gõ nhầm. Thử một trong các chỗ dưới đây.",
    links: [
      { href: "/project/", label: "Bài tập", note: "Luyện Java, SQL và dự án MiniWallet" },
      { href: "/interview/", label: "Phỏng vấn", note: "Câu hỏi theo chủ đề, từ dễ đến khó" },
      { href: "/", label: "Trang chủ", note: "Bắt đầu lại từ đầu" },
    ],
  },
  en: {
    code: "404",
    title: "This page could not be found",
    lead: "The link may have changed or been mistyped. Try one of these instead.",
    links: [
      { href: "/project/", label: "Exercises", note: "Java, SQL and the MiniWallet project" },
      { href: "/interview/", label: "Interview", note: "Questions by topic, easy to hard" },
      { href: "/", label: "Home", note: "Start over" },
    ],
  },
} satisfies Record<Locale, unknown>;

// Trang 404 trong khung site (app/[lang]/not-found.tsx): not-found không nhận params, nên đọc ngôn ngữ từ đường dẫn.
export function NotFoundView() {
  const pathname = usePathname() ?? "/";
  const locale: Locale = pathname === "/en" || pathname.startsWith("/en/") ? "en" : "vi";
  const text = strings[locale];
  return (
    <div className="px-4 py-12 sm:px-8 lg:py-20">
      <div className="max-w-[40rem]">
        <p className="font-mono text-meta text-muted-foreground">{text.code}</p>
        <h1 className="mt-2 text-title-sm text-balance text-foreground sm:text-title">{text.title}</h1>
        <p className="mt-3 text-lead text-muted-foreground">{text.lead}</p>
        <ul className="mt-8 border-t border-border">
          {text.links.map((link) => (
            <li key={link.href} className="border-b border-border">
              <Link href={localePath(locale, link.href)} className="group flex items-center gap-4 py-3.5 transition-colors hover:bg-item-hover sm:px-2">
                <span className="min-w-0 flex-1">
                  <span className="block text-ui font-semibold text-foreground group-hover:text-primary">{link.label}</span>
                  <span className="mt-0.5 block text-desc text-muted-foreground">{link.note}</span>
                </span>
                <ArrowRight className="size-4 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
