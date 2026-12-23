"use client";

import { memo, useMemo } from "react";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { InlineText } from "./inline-text";
import { letterOf, meaningLine, searchKey, type VocabTerm } from "./parse";
import { stagesOf, type StageOption } from "./stage-option";
import { vocabStrings, type VocabStrings } from "./strings";
import { useVocabData } from "./use-vocab-data";
import { useVocabFilters } from "./use-vocab-filters";
import { ALL_STAGES, SourceLine, VocabEmpty, VocabError, VocabFilters, VocabSkeleton } from "./vocab-controls";

const LETTERS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ", "#"];

// Thuật ngữ xếp A–Z, mỗi chữ cái một nhóm; từ lg có dải chữ cái dính trên đầu danh sách để nhảy nhanh.
// Tìm và chặng nằm trong URL (?q=&stage=); lọc chạy một lần mỗi khi ngừng gõ, dòng là memo nên chỉ dòng mới vào mới vẽ.
export function TermBrowser({ locale, stages }: { locale: Locale; stages: StageOption[] }) {
  const text = vocabStrings(locale);
  const { data, isError, retry } = useVocabData(locale);
  const { query, stage, search, setStage, isFiltered, clear } = useVocabFilters();

  const indexed = useMemo(() => (data?.terms ?? []).map((term) => ({ term, name: searchKey(term.term), meaning: searchKey(term.meanings.join(" ")), example: searchKey(term.examples.join(" ")) })), [data]);
  // Không tìm: nhóm A–Z. Đang tìm: một danh sách xếp theo độ khớp (tên bắt đầu bằng chữ tìm, tên chứa, nghĩa chứa, ví dụ chứa).
  const groups = useMemo(() => {
    const needle = searchKey(query.trim());
    const ranked: [VocabTerm, number][] = [];
    for (const { term, name, meaning, example } of indexed) {
      if (stage !== ALL_STAGES && !stagesOf(term).includes(stage)) continue;
      const rank = !needle ? 0 : name.startsWith(needle) ? 0 : name.includes(needle) ? 1 : meaning.includes(needle) ? 2 : example.includes(needle) ? 3 : -1;
      if (rank >= 0) ranked.push([term, rank]);
    }
    if (needle) return [{ letter: "", terms: ranked.sort((a, b) => a[1] - b[1]).map(([term]) => term) }].filter((group) => group.terms.length);
    const map = new Map<string, VocabTerm[]>();
    for (const [term] of ranked) {
      const letter = letterOf(term.term);
      map.set(letter, [...(map.get(letter) ?? []), term]);
    }
    return LETTERS.filter((letter) => map.has(letter)).map((letter) => ({ letter, terms: map.get(letter)! }));
  }, [indexed, query, stage]);
  const count = groups.reduce((sum, group) => sum + group.terms.length, 0);

  return (
    <div className="mt-6">
      <VocabFilters text={text} search={search} placeholder={text.search} stage={stage} onStage={setStage} stages={stages} />
      {isError ? (
        <VocabError text={text} onRetry={retry} />
      ) : !data ? (
        <VocabSkeleton label={text.loading} />
      ) : (
        <>
          <div className="sticky top-14 z-10 mt-5 flex items-center justify-between gap-4 border-b border-border bg-background py-2">
            <p className="text-ui text-muted-foreground tabular-nums" aria-live="polite">
              {text.termCount(count)}
            </p>
            <nav aria-label={text.letters} className={cn("hidden flex-wrap justify-end", !query.trim() && "lg:flex")}>
              {LETTERS.map((letter) => {
                const isPresent = groups.some((group) => group.letter === letter);
                return isPresent ? (
                  <a key={letter} href={`#letter-${letter}`} className="flex h-7 w-6 items-center rounded-md justify-center text-meta font-semibold text-foreground transition-colors hover:bg-item-hover hover:text-primary">
                    {letter}
                  </a>
                ) : (
                  <span key={letter} className="flex h-7 w-6 items-center justify-center text-meta text-muted-foreground/40" aria-hidden="true">
                    {letter}
                  </span>
                );
              })}
            </nav>
          </div>
          {count === 0 ? (
            <VocabEmpty message={text.noTerms} text={text} onClear={isFiltered ? clear : undefined} />
          ) : (
            groups.map((group) => (
              <section key={group.letter || "results"} id={group.letter ? `letter-${group.letter}` : undefined} aria-labelledby={group.letter ? `letter-title-${group.letter}` : undefined} className="scroll-mt-28 [content-visibility:auto] [contain-intrinsic-size:auto_1200px]">
                {group.letter && (
                  <h2 id={`letter-title-${group.letter}`} className="mt-6 text-subhead text-foreground">
                    {group.letter}
                  </h2>
                )}
                <ul className={cn("divide-y divide-border overflow-clip rounded-2xl border border-border bg-card", group.letter ? "mt-2" : "mt-4")}>
                  {group.terms.map((term) => (
                    <TermRow key={term.id} locale={locale} text={text} term={term} titles={data.posts} />
                  ))}
                </ul>
              </section>
            ))
          )}
        </>
      )}
    </div>
  );
}

// memo: lọc lại chỉ gắn / gỡ dòng, không vẽ lại 1.200 dòng đang đứng yên.
const TermRow = memo(function TermRow({ locale, text, term, titles }: { locale: Locale; text: VocabStrings; term: VocabTerm; titles: Record<string, string> }) {
  return (
    <li className="grid gap-x-6 gap-y-1 px-4 py-3.5 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] sm:px-5">
      <div className="min-w-0">
        <p className="text-item break-words text-foreground" lang="en">
          {term.term}
        </p>
        {term.ipa && <p className="text-meta text-muted-foreground">{term.ipa}</p>}
      </div>
      <div className="min-w-0">
        <p className="text-lead text-foreground">
          <InlineText text={meaningLine(term)} />
        </p>
        {term.examples.slice(0, 2).map((example) => (
          <p key={example} className={cn("mt-1 text-desc text-muted-foreground")} lang="en">
            <InlineText text={example} />
          </p>
        ))}
        <SourceLine locale={locale} text={text} posts={term.posts} titles={titles} className="mt-1.5" />
      </div>
    </li>
  );
});
