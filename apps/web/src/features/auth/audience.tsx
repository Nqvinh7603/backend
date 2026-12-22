"use client";

import type { ReactNode } from "react";
import { useCurrentUser } from "./current-user";

// Một chỗ có hai bản, khách và thành viên, trên trang dựng sẵn chung cho mọi người. Trong lúc hỏi /api/me cả hai bản nằm
// trong HTML, CSS chỉ hiện bản đúng với lần vào trước (html[data-banner-audience], đặt trước khi vẽ: features/banner), nên
// thành viên quay lại không thấy bản của khách nháy lên và trang không xô. Biết là ai rồi thì chỉ còn một bản.
export function ByAudience({ guest, member, className, as: Tag = "div" }: { guest?: ReactNode; member?: ReactNode; className?: string; as?: "div" | "span" }) {
  const { user, isLoading } = useCurrentUser();
  const classes = (audience: string) => [isLoading && audience, className].filter(Boolean).join(" ") || undefined;
  return (
    <>
      {guest && !user && <Tag className={classes("guest-only")}>{guest}</Tag>}
      {member && (user || isLoading) && <Tag className={classes("member-reserve")}>{member}</Tag>}
    </>
  );
}
