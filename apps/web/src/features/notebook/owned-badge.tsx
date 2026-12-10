"use client";

import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { useCurrentUser } from "@/features/auth/current-user";
import { getNotebookEntitlements, ownsNotebook, type NotebookEntitlements, type NotebookId } from "@/features/pro/notebooks";

// Giá hoặc "Đã sở hữu" trên thẻ mục lục. Trang mục lục là HTML tĩnh (giá); trình duyệt hỏi GET /api/notebooks/entitlements một
// lần cho cả trang (đã đăng nhập) rồi đổi giá thành nhãn. Chỉ để vẽ: quyền đọc thật quyết ở proxy (gate.ts hasNotebook).
let pending: Promise<NotebookEntitlements | null> | null = null;
function loadOnce() {
  pending ??= getNotebookEntitlements().catch(() => null);
  return pending;
}

export function PriceOrOwned({ id, price, ownedLabel }: { id: NotebookId | "all"; price: string; ownedLabel: string }) {
  const { user } = useCurrentUser();
  const [entitlements, setEntitlements] = useState<NotebookEntitlements | null>(null);
  useEffect(() => {
    if (!user) return;
    let isLive = true;
    void loadOnce().then((value) => isLive && setEntitlements(value));
    return () => {
      isLive = false;
    };
  }, [user]);
  const isOwned = id === "all" ? entitlements?.all === true : ownsNotebook(entitlements, id);
  if (isOwned)
    return (
      <span className="inline-flex items-center gap-1 text-tag text-success">
        <Check className="size-3.5" aria-hidden />
        {ownedLabel}
      </span>
    );
  return <span className="text-item tabular-nums text-foreground">{price}</span>;
}
