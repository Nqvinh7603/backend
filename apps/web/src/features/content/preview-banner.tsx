"use client";

import { EyeOff, Lock } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { contentStrings } from "@/features/admin/content-strings";
import { rowStatusMap, type ContentRow } from "@/features/admin/content-types";
import { api } from "@/features/api/client";
import { can, useCurrentUser } from "@/features/auth/current-user";
import { localePath, type Locale } from "@/lib/i18n";
import { resolveStatus, type ContentType, type Resolved } from "./status";

// Băng "bản xem trước" trên trang bài / câu hỏi, chỉ cho người có content.manage (người khác không bao giờ tới được
// trang ẩn: proxy trả 404). Trang dựng sẵn giống nhau cho mọi người, nên băng tự hỏi trạng thái ở trình duyệt.
export function ContentPreviewBanner({ locale, type, slug }: { locale: Locale; type: ContentType; slug: string }) {
  const { user } = useCurrentUser();
  const isManager = can(user, "content.manage");
  const [resolved, setResolved] = useState<Resolved | null>(null);

  useEffect(() => {
    if (!isManager) return;
    let isCancelled = false;
    api<ContentRow>(`/admin/content/item?type=${type}&slug=${encodeURIComponent(slug)}`).then(
      (row) => !isCancelled && setResolved(resolveStatus(rowStatusMap(row), type, slug, locale, row.frontmatter)),
      () => undefined,
    );
    return () => {
      isCancelled = true;
    };
  }, [isManager, type, slug, locale]);

  if (!isManager || !resolved || resolved.status === "published") return null;
  const text = contentStrings(locale).preview;
  const when = resolved.publishAt ? new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", { dateStyle: "medium", timeStyle: "short" }).format(new Date(resolved.publishAt)) : "";
  const message = resolved.scheduled ? text.scheduled(when) : resolved.status === "hidden" ? text.hidden : text.members;
  const Icon = resolved.status === "members" ? Lock : EyeOff;
  return (
    <div role="status" className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 border border-warning/40 bg-warning-bg px-4 py-3 text-ui text-foreground">
      <Icon className="size-4 shrink-0 text-warning" aria-hidden />
      <span className="min-w-0 flex-1">{message}</span>
      <Link href={localePath(locale, "/admin/")} className="font-semibold text-primary underline-offset-4 hover:underline">
        {text.manage}
      </Link>
    </div>
  );
}
