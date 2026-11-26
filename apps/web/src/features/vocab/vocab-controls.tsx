"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { StageOption } from "./stage-option";
import type { VocabStrings } from "./strings";

export const ALL_STAGES = "all";

// Ô tìm + bộ lọc chặng, chung cho Thuật ngữ và Câu mẫu.
export function VocabFilters({ text, query, onQuery, placeholder, stage, onStage, stages, className }: { text: VocabStrings; query: string; onQuery: (value: string) => void; placeholder: string; stage: string; onStage: (value: string) => void; stages: StageOption[]; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-3 sm:flex-row", className)}>
      <label className="relative min-w-0 flex-1">
        <span className="sr-only">{placeholder}</span>
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input type="search" value={query} onChange={(event) => onQuery(event.target.value)} placeholder={placeholder} className="pl-9" autoComplete="off" spellCheck={false} />
      </label>
      <StageSelect text={text} value={stage} onChange={onStage} stages={stages} />
    </div>
  );
}

export function StageSelect({ text, value, onChange, stages, className }: { text: VocabStrings; value: string; onChange: (value: string) => void; stages: StageOption[]; className?: string }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={text.stage} className={cn("w-full sm:w-64", className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL_STAGES}>{text.allStages}</SelectItem>
        {stages.map((option) => (
          <SelectItem key={option.id} value={option.id}>
            <span className="size-2 shrink-0" style={{ backgroundColor: option.color }} aria-hidden="true" />
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// "Từ bài: <tên bài>", tối đa hai bài rồi "và n bài khác". Không prefetch: danh sách có hàng nghìn link tới bài.
export function SourceLine({ locale, text, posts, titles, className }: { locale: Locale; text: VocabStrings; posts: string[]; titles: Record<string, string>; className?: string }) {
  const shown = posts.filter((slug) => titles[slug]).slice(0, 2);
  if (!shown.length) return null;
  const rest = posts.filter((slug) => titles[slug]).length - shown.length;
  return (
    <p className={cn("text-[13px] leading-5 text-muted-foreground", className)}>
      {text.from}{" "}
      {shown.map((slug, index) => (
        <span key={slug}>
          {index > 0 && ", "}
          <Link href={localePath(locale, `/posts/${slug}/`)} prefetch={false} className="text-foreground/80 underline decoration-border-strong underline-offset-3 hover:text-primary hover:decoration-primary">
            {titles[slug]}
          </Link>
        </span>
      ))}
      {rest > 0 && ` ${text.more(rest)}`}
    </p>
  );
}

export function StatusLine({ children }: { children: string }) {
  return <p className="border-y border-border py-6 text-[15px] text-muted-foreground" role="status">{children}</p>;
}
