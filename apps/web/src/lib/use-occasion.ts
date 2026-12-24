"use client";

import { useSyncExternalStore } from "react";
import { daysToTet, occasionOn, vnDate, type Occasion } from "./occasions";

export type Today = { occasion: Occasion | null; daysToTet: number | null };

const NONE: Today = { occasion: null, daysToTet: null };
let cached: Today | null = null;

// Tính một lần cho mỗi lần tải trang (trang mở qua đêm vẫn giữ dịp của lúc mở: đủ dùng cho trang trí).
function today(): Today {
  if (!cached) {
    const date = vnDate(new Date());
    cached = { occasion: occasionOn(date), daysToTet: daysToTet(date) };
  }
  return cached;
}

const subscribe = () => () => {};

// Dịp lễ hôm nay theo giờ Việt Nam. Bản prerender và lần vẽ đầu luôn là "không có gì" (không đọc đồng hồ lúc render, không
// lệch hydrate); ngay sau đó phía trình duyệt mới biết ngày. Mọi thứ dùng hook này phải nằm ở chỗ không đẩy bố cục.
export function useToday(): Today {
  return useSyncExternalStore(subscribe, today, () => NONE);
}

export const REPLAY_EVENT = "season:replay";
