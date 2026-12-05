"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { localePath, type Locale } from "@/lib/i18n";

// Trang cũ dùng #id của luồng (/architecture/#cache-aside): chuyển sang URL riêng của luồng.
// Tách khỏi simulator.tsx và nhận danh sách id qua props: mục lục Mô phỏng mở cho khách, nên JS của nó không được kéo theo
// dữ liệu các bước của mọi luồng (chỉ trang đầy đủ của thành viên mới tải bộ mô phỏng).
export function LegacyHashRedirect({ locale, ids }: { locale: Locale; ids: string[] }) {
  const router = useRouter();
  useEffect(() => {
    const id = location.hash.slice(1);
    if (ids.includes(id)) router.replace(localePath(locale, `/architecture/${id}/`));
  }, [locale, router, ids]);
  return null;
}
