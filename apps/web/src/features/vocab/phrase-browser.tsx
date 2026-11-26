"use client";

import { useDeferredValue, useMemo, useState } from "react";
import type { Locale } from "@/lib/i18n";
import { InlineText } from "./inline-text";
import { searchKey, type VocabPhrase } from "./parse";
import { stagesOf, type StageOption } from "./stage-option";
import { vocabStrings } from "./strings";
import { useVocabData } from "./use-vocab-data";
import { ALL_STAGES, SourceLine, StatusLine, VocabFilters } from "./vocab-controls";

// Câu mẫu: nhóm theo chặng lộ trình (câu nói về cùng một mảng kiến thức đứng gần nhau), theo thứ tự bài trong chặng.
export function PhraseBrowser({ locale, stages }: { locale: Locale; stages: StageOption[] }) {
  const text = vocabStrings(locale);
  const { data, isError } = useVocabData(locale);
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState(ALL_STAGES);
  const deferredQuery = useDeferredValue(query);

  const indexed = useMemo(() => (data?.phrases ?? []).map((phrase) => ({ phrase, key: searchKey(phrase.text) })), [data]);
  const groups = useMemo(() => {
    const needle = searchKey(deferredQuery.trim());
    const map = new Map<string, VocabPhrase[]>();
    for (const { phrase, key } of indexed) {
      const own = stagesOf(phrase)[0];
      if (stage !== ALL_STAGES && !stagesOf(phrase).includes(stage)) continue;
      if (needle && !key.includes(needle)) continue;
      const group = stage === ALL_STAGES ? own : stage;
      map.set(group, [...(map.get(group) ?? []), phrase]);
    }
    return stages.filter((option) => map.has(option.id)).map((option) => ({ stage: option, phrases: map.get(option.id)! }));
  }, [indexed, deferredQuery, stage, stages]);
  const count = groups.reduce((sum, group) => sum + group.phrases.length, 0);

  return (
    <div className="mt-6">
      <p className="text-[15px] leading-6 text-muted-foreground">{text.phrasesLead}</p>
      <VocabFilters text={text} query={query} onQuery={setQuery} placeholder={text.searchPhrases} stage={stage} onStage={setStage} stages={stages} className="mt-4" />
      {isError ? (
        <StatusLine>{text.loadError}</StatusLine>
      ) : !data ? (
        <StatusLine>{text.loading}</StatusLine>
      ) : (
        <>
          <p className="mt-5 border-b border-border py-2 text-[14px] text-muted-foreground tabular-nums" role="status">
            {text.phraseCount(count)}
          </p>
          {count === 0 ? (
            <p className="border-b border-border py-6 text-[15px] text-muted-foreground">{text.noPhrases}</p>
          ) : (
            groups.map((group) => (
              <section key={group.stage.id} aria-labelledby={`stage-${group.stage.id}`} className="[content-visibility:auto] [contain-intrinsic-size:auto_1600px]">
                <h2 id={`stage-${group.stage.id}`} className="mt-6 flex items-center gap-2 text-[18px] leading-7 font-semibold text-foreground">
                  <span className="size-2.5 shrink-0" style={{ backgroundColor: group.stage.color }} aria-hidden="true" />
                  {group.stage.label}
                </h2>
                <ul className="mt-2 divide-y divide-border border-y border-border">
                  {group.phrases.map((phrase) => (
                    <li key={phrase.id} className="py-3.5">
                      <p className="text-[16px] leading-[26px] text-foreground/85" lang="en">
                        <InlineText text={phrase.text} />
                      </p>
                      <SourceLine locale={locale} text={text} posts={phrase.posts} titles={data.posts} className="mt-1" />
                    </li>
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
