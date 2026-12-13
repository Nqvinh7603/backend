"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import type { Locale } from "@/lib/i18n";
import { ShareDeleteButton } from "./share-delete-button";

// Trên trang /s/<mã>/: chỉ chủ nhân thấy nút xoá (GET /api/shares/<mã>/mine sau khi biết đã đăng nhập). Nút nằm cuối hàng
// "Sao chép link · Tải ảnh", cùng chiều cao, nên hiện ra sau không đẩy nội dung nào. Xoá xong thì tải lại trang (thành "đã xoá").
export function ShareOwnerDelete({ locale, id }: { locale: Locale; id: string }) {
  const { user } = useCurrentUser();
  const router = useRouter();
  const [isMine, setMine] = useState(false);

  useEffect(() => {
    if (!user) return;
    let isActive = true;
    api<{ mine: boolean }>(`/shares/${id}/mine`)
      .then((body) => isActive && setMine(body.mine))
      .catch(() => undefined);
    return () => {
      isActive = false;
    };
  }, [user, id]);

  if (!user || !isMine) return null;
  return <ShareDeleteButton locale={locale} id={id} compact onDeleted={() => router.refresh()} />;
}
