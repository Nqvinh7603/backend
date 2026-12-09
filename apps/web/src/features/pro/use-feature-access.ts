"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/features/api/client";
import { featureAccessPath, type FeatureAccess, type MaxFeature } from "./entitlements";

// Hỏi API một mục Max có mở cho thành viên không (không trừ lượt thử). enabled=false: không hỏi (khách, trang chưa cần).
export function useFeatureAccess(feature: MaxFeature, item: string | null, enabled = true) {
  const [access, setAccess] = useState<FeatureAccess | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!enabled || !item) return;
    let isCancelled = false;
    api<FeatureAccess>(featureAccessPath(feature, item))
      .then((value) => !isCancelled && setAccess(value))
      .catch(() => !isCancelled && setAccess(null));
    return () => {
      isCancelled = true;
    };
  }, [feature, item, enabled, version]);
  const reload = useCallback(() => setVersion((value) => value + 1), []);
  return { access, reload };
}
