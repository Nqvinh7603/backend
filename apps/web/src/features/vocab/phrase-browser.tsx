"use client";

import { useMemo } from "react";
import type { Locale } from "@/lib/i18n";
import { InlineText } from "./inline-text";
import { searchKey, type VocabPhrase } from "./parse";
import { stagesOf, type StageOption } from "./stage-option";
import { vocabStrings } from "./strings";
import { useVocabData } from "./use-vocab-data";
import { useVocabFilters } from "./use-vocab-filters";
import { ALL_STAGES, SourceLine, VocabEmpty, VocabError, VocabFilters, VocabSkeleton } from "./vocab-controls";

// Câu mẫu: nhóm theo chặng lộ trình (câu nói về cùng một mảng kiến thức đứng gần nhau), theo thứ tự bài trong chặng.
export function PhraseBrowser({ locale, stages }: { locale: Locale; stages: StageOption[] }) {
  const text = vocabStrings(locale);
  const { data, isError, retry } = useVocabData(locale);
  const { query, stage, search, setStage, isFiltered, clear } = useVocabFilters();

  const indexed = useMemo(() => (data?.phrases ?? []).map((phrase) => ({ phrase, key: searchKey(phrase.text) })), [data]);
  const groups = useMemo(() => {
    const needle = searchKey(query.trim());
    const map = new Map<string, VocabPhrase[]>();
    for (const { phrase, key } of indexed) {
      const own = stagesOf(phrase)[0];
      if (stage !== ALL_STAGES && !stagesOf(phrase).includes(stage)) continue;
      if (needle && !key.includes(needle)) continue;
      const group = stage === ALL_STAGES ? own : stage;
      map.set(group, [...(map.get(group) ?? []), phrase]);
    }
    return stages.filter((option) => map.has(option.id)).map((option) => ({ stage: option, phrases: map.get(option.id)! }));
  }, [indexed, query, stage, stages]);
  const count = groups.reduce((sum, group) => sum + group.phrases.length, 0);

  return (
    <div className="mt-6">
      <p className="text-desc text-muted-foreground">{text.phrasesLead}</p>
      <VocabFilters text={text} search={search} placeholder={text.searchPhrases} stage={stage} onStage={setStage} stages={stages} className="mt-4" />
      {isError ? (
        <VocabError text={text} onRetry={retry} />
      ) : !data ? (
        <VocabSkeleton label={text.loading} />
      ) : (
        <>
          <p className="mt-5 py-2 text-ui text-muted-foreground tabular-nums" aria-live="polite">
            {text.phraseCount(count)}
          </p>
          {count === 0 ? (
            <VocabEmpty message={text.noPhrases} text={text} onClear={isFiltered ? clear : undefined} />
          ) : (
            groups.map((group) => (
              <section key={group.stage.id} aria-labelledby={`stage-${group.stage.id}`} className="[content-visibility:auto] [contain-intrinsic-size:auto_1600px]">
                <h2 id={`stage-${group.stage.id}`} className="mt-6 flex items-center gap-2 text-subhead text-foreground">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: group.stage.color }} aria-hidden="true" />
                  {group.stage.label}
                </h2>
                <ul className="mt-2 divide-y divide-border overflow-clip rounded-2xl border border-border bg-card">
                  {group.phrases.map((phrase) => (
                    <li key={phrase.id} className="px-4 py-3.5 sm:px-5">
                      <p className="text-lead text-foreground" lang="en">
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
