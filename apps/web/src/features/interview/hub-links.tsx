import { CalendarCheck, FileCode2, Gauge, Map as MapIcon } from "lucide-react";
import Link from "next/link";
import { localePath, type Locale } from "@/lib/i18n";
import { interviewStrings } from "./strings";

// Bốn cách ôn, không có mục riêng trên menu; một bảng kẻ mảnh, không phải bốn thẻ. Thứ tự: biết mình yếu gì trước, rồi ôn theo lộ trình chung, theo tin tuyển dụng, theo dự án.
export function HubLinks({ locale, className }: { locale: Locale; className?: string }) {
  const text = interviewStrings(locale).hub.links;
  const items = [
    { href: "/level-test/", icon: Gauge, ...text.level },
    { href: "/roadmap/interview/", icon: MapIcon, ...text.roadmap },
    { href: "/jd/", icon: CalendarCheck, ...text.jd },
    { href: "/projects/try/", icon: FileCode2, ...text.project },
  ];
  return (
    <section aria-labelledby="interview-ways" className={className}>
      <h2 id="interview-ways" className="text-title-sm font-semibold text-balance text-foreground">
        {text.heading}
      </h2>
      <ul className="mt-4 grid grid-cols-1 gap-px overflow-clip rounded-2xl border border-border bg-border sm:grid-cols-2">
        {items.map(({ href, icon: Icon, title, note }) => (
          <li key={href} className="min-w-0">
            <Link href={localePath(locale, href)} className="group flex h-full gap-3 bg-card px-5 py-4 -outline-offset-2 transition-colors hover:bg-item-hover">
              <Icon className="mt-0.5 size-5 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-item text-foreground group-hover:text-primary">{title}</span>
                <span className="mt-0.5 block text-desc text-pretty text-muted-foreground">{note}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
