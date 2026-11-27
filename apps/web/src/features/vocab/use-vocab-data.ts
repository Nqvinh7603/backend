"use client";

import { useCallback, useEffect, useState } from "react";
import { localePath, type Locale } from "@/lib/i18n";
import type { VocabData } from "./parse";

// Bộ từ vựng (vài trăm KB) là JSON tĩnh /vocab/data/, tải một lần mỗi ngôn ngữ và dùng chung cho ba tab.
const cache = new Map<Locale, Promise<VocabData>>();

function load(locale: Locale) {
  let pending = cache.get(locale);
  if (!pending) {
    pending = fetch(localePath(locale, "/vocab/data/")).then((response) => {
      if (!response.ok) throw new Error(`vocab ${response.status}`);
      return response.json() as Promise<VocabData>;
    });
    pending.catch(() => cache.delete(locale));
    cache.set(locale, pending);
  }
  return pending;
}

export type VocabState = { data: VocabData | null; isError: boolean };

// retry(): tải lại sau lỗi mạng (bộ nhớ đệm đã xoá promise hỏng, nên lần sau gọi fetch mới).
export function useVocabData(locale: Locale): VocabState & { retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<VocabState & { attempt: number }>({ data: null, isError: false, attempt: 0 });
  useEffect(() => {
    let isActive = true;
    load(locale).then(
      (data) => isActive && setState({ data, isError: false, attempt }),
      () => isActive && setState({ data: null, isError: true, attempt }),
    );
    return () => {
      isActive = false;
    };
  }, [locale, attempt]);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  // Đang thử lại: hiện khung chờ, không hiện lỗi cũ.
  const isRetrying = state.attempt !== attempt;
  return { data: state.data, isError: state.isError && !isRetrying, retry };
}
