"use client";

import { useUrlParams } from "@/lib/url-state";
import { useSearchField } from "@/lib/use-search-field";
import { ALL_STAGES } from "./vocab-controls";

// Bộ lọc Thuật ngữ / Câu mẫu trong URL: ?q= (ghi sau khi ngừng gõ) và ?stage= (đổi là một bước Back được).
export function useVocabFilters() {
  const [params, setParams] = useUrlParams();
  const query = params.get("q") ?? "";
  const stage = params.get("stage") || ALL_STAGES;
  const search = useSearchField(query, (q, mode) => setParams({ q }, mode));
  return {
    query,
    stage,
    search: search.inputProps,
    setStage: (value: string) => setParams({ stage: value }, "push", { stage: ALL_STAGES }),
    isFiltered: Boolean(query.trim()) || stage !== ALL_STAGES,
    clear: () => setParams({ q: "", stage: "" }, "push"),
  };
}
