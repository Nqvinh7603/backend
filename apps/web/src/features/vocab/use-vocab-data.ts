"use client";

import { useEffect, useState } from "react";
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

export function useVocabData(locale: Locale): VocabState {
  const [state, setState] = useState<VocabState>({ data: null, isError: false });
  useEffect(() => {
    let isActive = true;
    load(locale).then(
      (data) => isActive && setState({ data, isError: false }),
      () => isActive && setState({ data: null, isError: true }),
    );
    return () => {
      isActive = false;
    };
  }, [locale]);
  return state;
}
