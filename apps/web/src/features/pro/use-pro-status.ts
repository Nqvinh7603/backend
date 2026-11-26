"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/features/api/client";
import type { ProStatus } from "./types";

// GET /api/pro/status: hạng, Pro còn hạn tới đâu, yêu cầu gần nhất, giá gói (kèm ưu đãi) và đơn đang mở.
export function useProStatus(locale: "vi" | "en", enabled = true) {
  const [status, setStatus] = useState<ProStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let isCancelled = false;
    api<ProStatus>(`/pro/status?locale=${locale}`)
      .then((value) => !isCancelled && (setStatus(value), setError(null)))
      .catch((cause: unknown) => !isCancelled && setError(cause instanceof Error ? cause.message : String(cause)));
    return () => {
      isCancelled = true;
    };
  }, [enabled, version, locale]);
  const reload = useCallback(() => setVersion((value) => value + 1), []);
  return { status, error, reload, setStatus };
}
