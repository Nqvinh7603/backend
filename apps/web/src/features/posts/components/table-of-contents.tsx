"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import type { Heading } from "@/features/posts/server/markdown";
import { cn } from "@/lib/utils";

// Mục lục bài: cột phải dính (xl) có vạch tiến độ đọc như một span, mục đang đọc tô màu nhấn.
// Dưới xl: một khối gập "Trong bài này" ở đầu bài (variant="inline").
export function TableOfContents({ headings, title, variant = "aside" }: { headings: Heading[]; title: string; variant?: "aside" | "inline" }) {
  const active = useActiveHeading(headings);
  const percent = useReadingPercent(variant === "aside");
  if (headings.length < 2) return null;

  const list = (
    <ul className="flex flex-col gap-1">
      {headings.map((heading) => (
        <li key={heading.id}>
          <a
            href={`#${heading.id}`}
            aria-current={active === heading.id ? "location" : undefined}
            title={heading.text}
            className={cn(
              "block truncate py-1 text-ui leading-snug transition-colors hover:text-foreground",
              heading.depth === 3 && "pl-3",
              active === heading.id ? "font-semibold text-primary" : "text-muted-foreground",
            )}
          >
            {heading.text}
          </a>
        </li>
      ))}
    </ul>
  );

  if (variant === "inline") {
    return (
      <details className="group rounded-2xl border border-border bg-card">
        <summary className="flex h-12 cursor-pointer list-none items-center justify-between px-4 text-ui font-semibold text-foreground [&::-webkit-details-marker]:hidden">
          {title}
          <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
        </summary>
        <nav aria-label={title} className="px-4 pb-4">
          {list}
        </nav>
      </details>
    );
  }

  return (
    <nav aria-label={title}>
      <p className="text-label text-muted-foreground">{title}</p>
      <div className="mt-3 h-1 overflow-hidden rounded-full bg-border" aria-hidden="true">
        {/* scaleX và không transition: thanh đổi liên tục khi cuộn (mỗi nấc 1%); width bắt tính lại bố cục, còn transition thì
            chạy lại từ đầu ở mỗi khung hình, WebKit phải vẽ lại suốt lúc cuộn. */}
        <div className="h-1 origin-left rounded-full bg-primary" style={{ transform: `scaleX(${percent / 100})` }} />
      </div>
      <div className="mt-4">{list}</div>
    </nav>
  );
}

function useActiveHeading(headings: Heading[]) {
  const [active, setActive] = useState<string>();
  useEffect(() => {
    const elements = headings.flatMap((heading) => document.getElementById(heading.id) ?? []);
    if (!elements.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) setActive(visible.target.id);
      },
      { rootMargin: "-72px 0px -70% 0px" },
    );
    for (const element of elements) observer.observe(element);
    return () => observer.disconnect();
  }, [headings]);
  return active;
}

// Phần trăm nguyên: cuộn trong cùng một phần trăm thì mục lục không render lại.
function useReadingPercent(isEnabled: boolean) {
  const [percent, setPercent] = useState(0);
  useEffect(() => {
    if (!isEnabled) return;
    const article = document.querySelector<HTMLElement>("[data-reading]");
    if (!article) return;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = article.getBoundingClientRect();
        const total = box.height - window.innerHeight * 0.6;
        setPercent(Math.round(Math.min(1, Math.max(0, (-box.top + 80) / Math.max(total, 1))) * 100));
      });
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [isEnabled]);
  return percent;
}
