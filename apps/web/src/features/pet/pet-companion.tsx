"use client";

import { lazy, Suspense } from "react";
import { useCurrentUser } from "@/features/auth/current-user";
import type { Locale } from "@/lib/i18n";
import { isPetHiddenRoute } from "./gate";
import { usePetHidden } from "./store";

const PetLayer = lazy(() => import("./pet-layer"));

// Con linh thú chạy quanh trang, gắn ở khung app. Người không có cờ petGarden không tải thêm gì ngoài file nhỏ này.
export function PetCompanion({ locale, pathname }: { locale: Locale; pathname: string }) {
  const { user } = useCurrentUser();
  const isHidden = usePetHidden();
  if (user?.features?.petGarden !== true || isHidden || isPetHiddenRoute(pathname)) return null;
  return (
    <Suspense fallback={null}>
      <PetLayer locale={locale} pathname={pathname} />
    </Suspense>
  );
}
