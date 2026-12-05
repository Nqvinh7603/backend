"use client";

import { ArrowUpRight, Bot, Coffee, Compass, Database, FlaskConical, Leaf, Lock, MessagesSquare, Plug, Puzzle, Send, Server, Shield, ShieldAlert, Wrench, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { useCurrentUser } from "@/features/auth/current-user";
import { isDarkBrand, logoByKey } from "@/features/posts/tech-logos";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { filterItems, GUEST_LIMIT, isInternal, RESOURCE_TAGS, resourceSteps, resourceTitle, totalResources, type Resource, type ResourceTag } from "./data";
import { resourceStrings, type ResourceStrings } from "./strings";

const TAG_ICONS: Record<ResourceTag, LucideIcon> = {
  steelreed: Compass,
  java: Coffee,
  spring: Leaf,
  data: Database,
  messaging: Send,
  devops: Server,
  security: Shield,
  ai: Bot,
  skill: Puzzle,
  mcp: Plug,
  testing: FlaskConical,
  tooling: Wrench,
  interview: MessagesSquare,
};

// Danh sách bốn bước + ô tìm + chip lọc theo loại. Khách (và lúc chưa biết là ai: bản server, máy tìm kiếm) thấy GUEST_LIMIT
// mục đầu mỗi bước và nút tạo tài khoản; thành viên thấy đủ. Lọc chạy trên toàn bộ mục, khách vẫn chỉ thấy GUEST_LIMIT mục khớp.
export function ResourceCatalog({ locale }: { locale: Locale }) {
  const text = resourceStrings(locale);
  const { user } = useCurrentUser();
  const isMember = Boolean(user);
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState<ResourceTag | null>(null);
  const isFiltered = Boolean(tag || query.trim());
  const signupHref = `${localePath(locale, "/signup/")}?next=${encodeURIComponent(localePath(locale, "/resources/"))}`;

  const steps = resourceSteps.map((step, index) => ({ step, number: index + 1, matches: filterItems(step.items, locale, tag, query) })).filter(({ matches }) => matches.length > 0);

  return (
    <>
      <div className="mt-8 grid gap-3">
        <SearchInput value={query} onValueChange={setQuery} onClear={() => setQuery("")} placeholder={text.search} aria-label={text.search} clearLabel={text.clearSearch} className="max-w-md" />
        <div role="group" aria-label={text.filterLabel} className="flex flex-wrap gap-2">
          <Chip isActive={!tag} onClick={() => setTag(null)}>
            {text.all}
          </Chip>
          {RESOURCE_TAGS.map((key) => (
            <Chip key={key} isActive={tag === key} onClick={() => setTag(tag === key ? null : key)}>
              {text.tags[key]}
            </Chip>
          ))}
        </div>
      </div>

      {steps.length === 0 && (
        <div className="mt-10 border-t border-border pt-6 text-desc text-muted-foreground">
          <p>{text.empty}</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => {
              setQuery("");
              setTag(null);
            }}
          >
            {text.reset}
          </Button>
        </div>
      )}

      {steps.map(({ step, number, matches }) => {
        const shown = isMember ? matches : matches.slice(0, GUEST_LIMIT);
        const hidden = matches.length - shown.length;
        const headingId = `step-${step.id}`;
        return (
          <section key={step.id} aria-labelledby={headingId} className="mt-12">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b-2 border-foreground pb-3">
              <span className="text-meta font-semibold text-primary tabular-nums">{text.step(number)}</span>
              <h2 id={headingId} className="text-subhead text-foreground">
                {step.title[locale]}
              </h2>
              <span className="ml-auto text-meta text-muted-foreground tabular-nums">{text.count(isFiltered ? matches.length : step.items.length)}</span>
            </div>
            <p className="mt-3 max-w-3xl text-desc text-muted-foreground">{step.intro[locale]}</p>
            {step.note && (
              <p className="mt-3 flex items-start gap-2 text-desc text-foreground">
                <ShieldAlert className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                {step.note[locale]}
              </p>
            )}
            <ul className="mt-4 grid border-t border-border xl:grid-cols-2 xl:gap-x-10">
              {shown.map((item) => (
                <ResourceRow key={item.id} item={item} locale={locale} text={text} />
              ))}
            </ul>
            {hidden > 0 && (
              <div className="flex flex-col gap-3 border-b border-border bg-primary-light px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="flex items-center gap-2 text-desc text-foreground">
                  <Lock className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  {text.hidden(hidden)}
                </p>
                <Button asChild size="sm" className="h-auto min-h-8 py-1.5 font-semibold whitespace-normal">
                  <Link href={signupHref}>{text.unlock(totalResources)}</Link>
                </Button>
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}

function Chip({ isActive, onClick, children }: { isActive: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={isActive}
      onClick={onClick}
      className={cn(
        "h-8 cursor-pointer border px-3 text-meta font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        isActive ? "border-primary bg-primary text-primary-foreground" : "border-border-strong bg-card text-foreground hover:bg-item-hover",
      )}
    >
      {children}
    </button>
  );
}

function ResourceRow({ item, locale, text }: { item: Resource; locale: Locale; text: ResourceStrings }) {
  const title = resourceTitle(item, locale);
  const internal = isInternal(item.href);
  const body = (
    <>
      <ResourceMark item={item} />
      <span className="min-w-0">
        <span className="flex items-start gap-1 text-item text-foreground group-hover:text-primary">
          <span className="min-w-0 break-words">{title}</span>
          {!internal && <ArrowUpRight className="mt-1 size-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />}
        </span>
        <span className="mt-1 block text-desc text-muted-foreground">{item.why[locale]}</span>
        <span className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-meta text-muted-foreground">
          <span>{text.tags[item.tag]}</span>
          {item.badge && <span className="border border-border-strong px-1.5 text-foreground">{text.badges[item.badge]}</span>}
          {!internal && <span className="min-w-0 truncate">{new URL(item.href).hostname.replace(/^www\./, "")}</span>}
        </span>
      </span>
    </>
  );
  const className = "group grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3 py-4 transition-colors hover:bg-item-hover sm:px-2";
  return (
    <li className="border-b border-border">
      {internal ? (
        <Link href={localePath(locale, item.href)} className={className}>
          {body}
        </Link>
      ) : (
        <a href={item.href} target="_blank" rel="noopener noreferrer" className={className}>
          {body}
          <span className="sr-only"> ({text.external})</span>
        </a>
      )}
    </li>
  );
}

// Logo công nghệ nếu có (Simple Icons), không thì icon nét theo loại. Ô vuông phẳng, cùng cỡ để tên thẳng hàng.
function ResourceMark({ item }: { item: Resource }) {
  const logo = item.logo ? logoByKey(item.logo) : undefined;
  const Icon = TAG_ICONS[item.tag];
  return (
    <span className="flex size-9 items-center justify-center border border-border bg-card" aria-hidden="true">
      {logo?.path ? (
        <svg viewBox="0 0 24 24" className="size-5" fill={isDarkBrand(logo.hex) ? "currentColor" : `#${logo.hex}`}>
          <path d={logo.path} />
        </svg>
      ) : (
        <Icon className={cn("size-5", item.tag === "steelreed" ? "text-primary" : "text-muted-foreground")} strokeWidth={1.75} />
      )}
    </span>
  );
}
