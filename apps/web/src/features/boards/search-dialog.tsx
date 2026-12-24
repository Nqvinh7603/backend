"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { localePath, type Locale } from "@/lib/i18n";
import { boardsApi } from "./api";
import { tileStyle } from "./colors";
import type { BoardStrings } from "./strings";
import type { SearchHit } from "./types";

export function cardHref(locale: Locale, hit: Pick<SearchHit, "boardId" | "cardId">) {
  return `${localePath(locale, `/me/boards/${hit.boardId}/`)}?card=${hit.cardId}`;
}

// Tìm thẻ trên mọi bảng của mình (tên và mô tả), đợi 250ms sau khi ngừng gõ.
export function useCardSearch(query: string) {
  const [result, setResult] = useState<{ q: string; hits: SearchHit[] } | null>(null);
  const q = query.trim();
  useEffect(() => {
    if (q.length < 2) return;
    let alive = true;
    const timer = setTimeout(() => {
      boardsApi
        .search(q)
        .then((hits) => alive && setResult({ q, hits }))
        .catch(() => alive && setResult({ q, hits: [] }));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [q]);
  return q.length >= 2 && result?.q === q ? result.hits : null;
}

export function SearchHits({ hits, locale, t, onPick }: { hits: SearchHit[]; locale: Locale; t: BoardStrings; onPick?: () => void }) {
  if (!hits.length) return <p className="px-1 py-2 text-ui text-muted-foreground">{t.noCards}</p>;
  return (
    <ul className="grid gap-1">
      {hits.map((hit) => (
        <li key={hit.cardId}>
          <Link href={cardHref(locale, hit)} onClick={onPick} className="flex items-center gap-3 px-2 py-2 hover:bg-item-hover">
            <span className="size-8 shrink-0 rounded-[6px]" style={tileStyle(hit.boardColor)} aria-hidden="true" />
            <span className="min-w-0">
              <span className="block truncate text-ui font-semibold text-foreground">{hit.title}</span>
              <span className="flex min-w-0 gap-x-3 text-meta text-muted-foreground">
                <span className="min-w-0 truncate">{t.inList(hit.listTitle, hit.boardTitle)}</span>
                {hit.archived && <span className="shrink-0">{t.archivedTag}</span>}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function SearchDialog({ open, onOpenChange, locale, t }: { open: boolean; onOpenChange: (open: boolean) => void; locale: Locale; t: BoardStrings }) {
  const [query, setQuery] = useState("");
  const hits = useCardSearch(query);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-[12dvh] translate-y-0 sm:max-w-lg" aria-describedby={undefined}>
        <DialogTitle>{t.searchCards}</DialogTitle>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input autoFocus value={query} placeholder={t.searchPlaceholder} aria-label={t.searchCards} className="pl-9" onChange={(event) => setQuery(event.target.value)} />
        </div>
        <div className="max-h-[50dvh] overflow-y-auto">{hits && <SearchHits hits={hits} locale={locale} t={t} onPick={() => onOpenChange(false)} />}</div>
      </DialogContent>
    </Dialog>
  );
}
