"use client";

import { RotateCw } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { localePath, type Locale } from "@/lib/i18n";
import type { useSearchField } from "@/lib/use-search-field";
import { cn } from "@/lib/utils";
import type { StageOption } from "./stage-option";
import { vocabStrings, type VocabStrings } from "./strings";

export const ALL_STAGES = "all";

type SearchProps = ReturnType<typeof useSearchField>["inputProps"];

// Ô tìm + bộ lọc chặng, chung cho Thuật ngữ và Câu mẫu. Không có `search` (khung tĩnh lúc chưa chạy JS) thì ô chỉ để xem.
export function VocabFilters({ text, search, placeholder, stage, onStage, stages, className }: { text: VocabStrings; search?: SearchProps; placeholder: string; stage: string; onStage?: (value: string) => void; stages: StageOption[]; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-3 sm:flex-row", className)}>
      <SearchInput {...(search ?? { value: "", onValueChange: () => {}, onClear: () => {}, readOnly: true })} placeholder={placeholder} aria-label={placeholder} clearLabel={text.clearSearch} className="flex-1" />
      <StageSelect text={text} value={stage} onChange={onStage ?? (() => {})} stages={stages} />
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
    <p className={cn("text-meta text-muted-foreground", className)}>
      {text.from}{" "}
      {shown.map((slug, index) => (
        <span key={slug}>
          {index > 0 && ", "}
          <Link href={localePath(locale, `/posts/${slug}/`)} className="text-foreground underline decoration-border-strong underline-offset-3 hover:text-primary hover:decoration-primary">
            {titles[slug]}
          </Link>
        </span>
      ))}
      {rest > 0 && ` ${text.more(rest)}`}
    </p>
  );
}

// Khung chờ cùng nhịp với dòng thật (tên + nghĩa + ví dụ), để danh sách hiện ra không đẩy trang.
export function VocabSkeleton({ label, rows = 8 }: { label: string; rows?: number }) {
  return (
    <div className="mt-5" role="status" aria-busy="true">
      <span className="sr-only">{label}</span>
      <div className="flex h-[37px] items-center border-b border-border">
        <Skeleton className="h-4 w-28" />
      </div>
      <ul className="mt-4 divide-y divide-border overflow-clip rounded-2xl border border-border bg-card" aria-hidden="true">
        {Array.from({ length: rows }, (_, index) => (
          <li key={index} className="grid gap-x-6 gap-y-2 px-4 py-4 sm:px-5 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
            <Skeleton className="h-5 w-32" />
            <div className="flex flex-col gap-2">
              <Skeleton className="h-5 w-4/5" />
              <Skeleton className="h-4 w-3/5" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function VocabError({ text, onRetry }: { text: VocabStrings; onRetry: () => void }) {
  return (
    <div role="alert" className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-5">
      <p className="text-ui text-muted-foreground">{text.loadError}</p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        <RotateCw />
        {text.retry}
      </Button>
    </div>
  );
}

export function VocabEmpty({ message, text, onClear }: { message: string; text: VocabStrings; onClear?: () => void }) {
  return (
    <div className="mt-4 flex flex-col items-start gap-4 rounded-2xl border border-border bg-card p-6">
      <p className="text-ui text-muted-foreground">{message}</p>
      {onClear && (
        <Button variant="outline" size="sm" onClick={onClear}>
          {text.clearFilters}
        </Button>
      )}
    </div>
  );
}

// Khung tĩnh trong lúc đọc ?q=&stage= (Suspense của useSearchParams): cùng bố cục với màn thật, không nhảy khi JS chạy.
export function VocabFallback({ locale, kind, stages }: { locale: Locale; kind: "terms" | "phrases" | "practice"; stages: StageOption[] }) {
  const text = vocabStrings(locale);
  const withFilters = kind !== "practice";
  const placeholder = kind === "phrases" ? text.searchPhrases : text.search;
  return (
    <div className="mt-6">
      {withFilters && <VocabFilters text={text} placeholder={placeholder} stage={ALL_STAGES} stages={stages} />}
      <VocabSkeleton label={text.loading} />
    </div>
  );
}
