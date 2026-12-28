import Link from "next/link";
import { localePath, type Locale } from "@/lib/i18n";
import { interviewStrings } from "./strings";

// Bốn việc quanh việc ôn, không có mục riêng trên menu (27/12/2026): lộ trình ôn, kiểm tra trình độ, dán JD ra lịch ôn, dán file dự án.
export function HubLinks({ locale, className }: { locale: Locale; className?: string }) {
  const text = interviewStrings(locale).hub.links;
  const items = [
    { href: "/roadmap/interview/", ...text.roadmap },
    { href: "/level-test/", ...text.level },
    { href: "/jd/", ...text.jd },
    { href: "/projects/try/", ...text.project },
  ];
  return (
    <ul className={`grid grid-cols-1 gap-x-10 gap-y-5 border-t border-border pt-7 sm:grid-cols-2 min-[80rem]:grid-cols-4 ${className ?? ""}`}>
      {items.map(({ href, title, note }) => (
        <li key={href} className="min-w-0">
          <Link href={localePath(locale, href)} className="text-item text-primary underline-offset-4 hover:underline">
            {title}
          </Link>
          <p className="mt-0.5 text-desc text-pretty text-muted-foreground">{note}</p>
        </li>
      ))}
    </ul>
  );
}
