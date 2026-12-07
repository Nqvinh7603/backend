"use client";

import { useEffect, useState } from "react";
import { api } from "@/features/api/client";
import { parseOffer, type LaunchOffer } from "./offer";

// Ưu đãi đang chạy cho thành viên đã đăng nhập (GET /api/pro/offer, không cache). Khách không gọi; lỗi mạng = không có ưu đãi.
export function useLaunchOffer(enabled: boolean) {
  const [offer, setOffer] = useState<LaunchOffer | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let isCancelled = false;
    api<unknown>("/pro/offer")
      .then((body) => !isCancelled && setOffer(parseOffer(body)))
      .catch(() => undefined);
    return () => {
      isCancelled = true;
    };
  }, [enabled]);
  return enabled ? offer : null;
}
