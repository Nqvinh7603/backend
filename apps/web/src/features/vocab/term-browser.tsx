"use client";

import { useDeferredValue, useMemo, useState } from "react";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { InlineText } from "./inline-text";
import { letterOf, meaningLine, searchKey, type VocabTerm } from "./parse";
import { stagesOf, type StageOption } from "./stage-option";
import { vocabStrings, type VocabStrings } from "./strings";
import { useVocabData } from "./use-vocab-data";
import { ALL_STAGES, SourceLine, StatusLine, VocabFilters } from "./vocab-controls";

const LETTERS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ", "#"];

// Thuật ngữ xếp A–Z, mỗi chữ cái một nhóm; từ lg có dải chữ cái dính trên đầu danh sách để nhảy nhanh.
export function TermBrowser({ locale, stages }: { locale: Locale; stages: StageOption[] }) {
  const text = vocabStrings(locale);
  const { data, isError } = useVocabData(locale);
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState(ALL_STAGES);
  const deferredQuery = useDeferredValue(query);

  const indexed = useMemo(() => (data?.terms ?? []).map((term) => ({ term, name: searchKey(term.term), meaning: searchKey(term.meanings.join(" ")), example: searchKey(term.examples.join(" ")) })), [data]);
  // Không tìm: nhóm A–Z. Đang tìm: một danh sách xếp theo độ khớp (tên bắt đầu bằng chữ tìm, tên chứa, nghĩa chứa, ví dụ chứa).
  const groups = useMemo(() => {
    const needle = searchKey(deferredQuery.trim());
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
  }, [indexed, deferredQuery, stage]);
  const count = groups.reduce((sum, group) => sum + group.terms.length, 0);

  return (
    <div className="mt-6">
      <VocabFilters text={text} query={query} onQuery={setQuery} placeholder={text.search} stage={stage} onStage={setStage} stages={stages} />
      {isError ? (
        <StatusLine>{text.loadError}</StatusLine>
      ) : !data ? (
        <StatusLine>{text.loading}</StatusLine>
      ) : (
        <>
          <div className="sticky top-14 z-10 mt-5 flex items-center justify-between gap-4 border-b border-border bg-background py-2">
            <p className="text-[14px] text-muted-foreground tabular-nums" role="status">
              {text.termCount(count)}
            </p>
            <nav aria-label={text.letters} className={cn("hidden flex-wrap justify-end", !deferredQuery.trim() && "lg:flex")}>
              {LETTERS.map((letter) => {
                const isPresent = groups.some((group) => group.letter === letter);
                return isPresent ? (
                  <a key={letter} href={`#letter-${letter}`} className="flex h-7 w-6 items-center justify-center text-[13px] font-medium text-foreground/80 transition-colors hover:bg-item-hover hover:text-primary">
                    {letter}
                  </a>
                ) : (
                  <span key={letter} className="flex h-7 w-6 items-center justify-center text-[13px] text-muted-foreground/40" aria-hidden="true">
                    {letter}
                  </span>
                );
              })}
            </nav>
          </div>
          {count === 0 ? (
            <p className="border-b border-border py-6 text-[15px] text-muted-foreground">{text.noTerms}</p>
          ) : (
            groups.map((group) => (
              <section key={group.letter || "results"} id={group.letter ? `letter-${group.letter}` : undefined} aria-labelledby={group.letter ? `letter-title-${group.letter}` : undefined} className="scroll-mt-28 [content-visibility:auto] [contain-intrinsic-size:auto_1200px]">
                {group.letter && (
                  <h2 id={`letter-title-${group.letter}`} className="mt-6 text-[18px] leading-7 font-semibold text-foreground">
                    {group.letter}
                  </h2>
                )}
                <ul className={cn("divide-y divide-border border-border", group.letter ? "mt-2 border-y" : "border-b")}>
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

function TermRow({ locale, text, term, titles }: { locale: Locale; text: VocabStrings; term: VocabTerm; titles: Record<string, string> }) {
  return (
    <li className="grid gap-x-6 gap-y-1 py-3.5 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
      <div className="min-w-0">
        <p className="text-[16px] leading-[26px] font-semibold break-words text-foreground" lang="en">
          {term.term}
        </p>
        {term.ipa && <p className="text-[13px] leading-5 text-muted-foreground">{term.ipa}</p>}
      </div>
      <div className="min-w-0">
        <p className="text-[16px] leading-[26px] text-foreground/85">
          <InlineText text={meaningLine(term)} />
        </p>
        {term.examples.slice(0, 2).map((example) => (
          <p key={example} className={cn("mt-1 text-[15px] leading-6 text-muted-foreground")} lang="en">
            <InlineText text={example} />
          </p>
        ))}
        <SourceLine locale={locale} text={text} posts={term.posts} titles={titles} className="mt-1.5" />
      </div>
    </li>
  );
}
