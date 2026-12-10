"use client";

import { useEffect, useState } from "react";
import { fetchLaunch } from "@/features/level-test/api";

// Pro Max đã bán chưa (công tắc của chủ site), cùng nguồn với trang Thi xếp cấp: GET /api/level-test/enabled → maxLaunched
// (công khai, cache 1 phút). Lỗi hay đang tải: coi như chưa ra mắt (không mời mua Max).
export function useMaxLaunched() {
  const [maxLaunched, setMaxLaunched] = useState(false);
  useEffect(() => {
    let isCancelled = false;
    fetchLaunch()
      .then((value) => !isCancelled && setMaxLaunched(value.maxLaunched === true))
      .catch(() => undefined);
    return () => {
      isCancelled = true;
    };
  }, []);
  return maxLaunched;
}
