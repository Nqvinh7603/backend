"use client";

import { UserCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/features/api/client";
import { relativeTime } from "@/features/comments/strings";
import type { Locale } from "@/lib/i18n";
import type { Actor } from "./rbac";
import { ListState } from "./pro-panel";
import { useCursorList } from "./use-cursor-list";
import { errorMessage } from "./use-resource";

export type Reason = "SPAM" | "ABUSE" | "OFF_TOPIC" | "OTHER";
export type QueueItem = {
  id: number;
  target: string;
  parentId?: number;
  author: { id: number; name?: string; email?: string; avatarUrl?: string; rank: number; banned: boolean };
  body?: string;
  status: "VISIBLE" | "HIDDEN" | "DELETED";
  reportCount: number;
  reasons: Reason[];
  notes: string[];
  createdAt: string;
};
type BanItem = { userId: number; name?: string; email?: string; reason?: string; createdAt: string };

export const commentStrings = {
  vi: {
    reasons: { SPAM: "Spam", ABUSE: "Xúc phạm", OFF_TOPIC: "Lạc đề", OTHER: "Khác" } satisfies Record<Reason, string>,
    reports: (n: number) => `${n} báo cáo`,
    hidden: "Đang ẩn",
    restore: "Giữ lại",
    delete: "Xoá",
    ban: "Chặn bình luận",
    unban: "Bỏ chặn",
    banned: "Đã chặn",
    banReason: "Lý do chặn (không bắt buộc)",
    confirmDelete: "Xoá bình luận này?",
    emptyQueue: "Không có bình luận nào cần xem.",
    done: "Đã xử lý.",
    emptyBans: "Chưa chặn ai.",
    more: "Xem thêm",
    open: "Mở",
    since: "Chặn",
    noRight: "Tác giả xếp hạng ngang hoặc trên bạn",
  },
  en: {
    reasons: { SPAM: "Spam", ABUSE: "Abuse", OFF_TOPIC: "Off topic", OTHER: "Other" },
    reports: (n: number) => `${n} ${n === 1 ? "report" : "reports"}`,
    hidden: "Hidden",
    restore: "Keep",
    delete: "Delete",
    ban: "Ban from comments",
    unban: "Unban",
    banned: "Banned",
    banReason: "Ban reason (optional)",
    confirmDelete: "Delete this comment?",
    emptyQueue: "Nothing to review.",
    done: "Done.",
    emptyBans: "Nobody is banned.",
    more: "Show more",
    open: "Open",
    since: "Banned",
    noRight: "The author ranks at or above you",
  },
} satisfies Record<Locale, unknown>;

// Đường dẫn trang chứa bình luận, để người duyệt mở xem ngữ cảnh. Câu hỏi: id "kb-<slug>" không mang chủ đề,
// nên đi qua /interview/kb/<slug>/, proxy chuyển (301) sang chủ đề hiện tại của câu; trình duyệt giữ nguyên #comment-<id>.
export function targetHref(locale: Locale, target: string, id: number) {
  const [kind, key] = target.split(/:(.*)/);
  const base = locale === "vi" ? "" : "/en";
  return kind === "post" ? `${base}/posts/${key}/#comment-${id}` : `${base}/interview/kb/${key.replace(/^kb-/, "")}/#comment-${id}`;
}

// Người bị chặn bình luận (mở từ bảng Nội dung trong ngăn bên phải): bỏ chặn từng người.
export function BanList({ locale, actor }: { locale: Locale; actor: Actor }) {
  const text = commentStrings[locale];
  const list = useCursorList<BanItem>((cursor) => `/admin/comment-bans${cursor ? `?cursor=${cursor}` : ""}`);

  async function unban(item: BanItem) {
    try {
      await api(`/admin/comment-bans/${item.userId}`, { method: "DELETE" });
      list.setItems((items) => items?.filter((entry) => entry.userId !== item.userId) ?? null);
      toast.success(text.done);
    } catch (cause) {
      toast.error(errorMessage(cause));
    }
  }

  return (
    <>
      <ListState locale={locale} onRetry={list.reload} error={list.error} isLoading={!list.items} isEmpty={list.items?.length === 0} empty={text.emptyBans} loading="" />
      {list.items && list.items.length > 0 && (
        <ul className="divide-y divide-border border-y border-border">
          {list.items.map((item) => (
            <li key={item.userId} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="text-ui font-semibold text-foreground">{item.name ?? "—"}</p>
                <p className="text-meta text-muted-foreground">
                  {item.email} · {text.since} {relativeTime(item.createdAt, locale)}
                  {item.reason && ` · ${item.reason}`}
                </p>
              </div>
              <Button size="sm" variant="outline" disabled={item.userId === actor.id} onClick={() => unban(item)}>
                <UserCheck />
                {text.unban}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {list.cursor && (
        <Button variant="outline" className="self-start" disabled={list.isLoading} onClick={list.more}>
          {text.more}
        </Button>
      )}
    </>
  );
}
