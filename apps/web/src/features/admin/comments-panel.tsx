"use client";

import { Ban, RotateCcw, Trash2, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/features/api/client";
import { CommentMarkdown } from "@/features/comments/markdown";
import { relativeTime } from "@/features/comments/strings";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { canModerateAuthor, type Actor } from "./rbac";
import { ListState } from "./pro-panel";
import { useStatusParam } from "./use-status-param";
import { useCursorList } from "./use-cursor-list";
import { errorMessage } from "./use-resource";

type Filter = "REPORTED" | "HIDDEN" | "BANS";
const FILTERS: Filter[] = ["REPORTED", "HIDDEN", "BANS"];
type Reason = "SPAM" | "ABUSE" | "OFF_TOPIC" | "OTHER";
type QueueItem = {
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

const strings = {
  vi: {
    filters: { REPORTED: "Bị báo cáo", HIDDEN: "Đang ẩn", BANS: "Bị chặn" } satisfies Record<Filter, string>,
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
    filters: { REPORTED: "Reported", HIDDEN: "Hidden", BANS: "Banned" },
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

// Đường dẫn trang chứa bình luận, để người duyệt mở xem ngữ cảnh. Câu hỏi: id "kb-<slug>" không mang chủ đề, nên mở phần tìm.
function targetHref(locale: Locale, target: string, id: number) {
  const [kind, key] = target.split(/:(.*)/);
  const base = locale === "vi" ? "" : "/en";
  return kind === "post" ? `${base}/posts/${key}/#comment-${id}` : `${base}/interview/?q=${encodeURIComponent(key.replace(/^kb-/, ""))}`;
}

// Tab Bình luận của khu quản trị (quyền comments.moderate): bình luận bị báo cáo / đang ẩn, danh sách bị chặn.
// Phân trang con trỏ (20 mỗi lần, mới nhất trước); luật hạng (chỉ tác giả xếp dưới mình) chép từ API để ẩn nút vô dụng.
export function CommentsPanel({ locale, actor }: { locale: Locale; actor: Actor }) {
  const text = strings[locale];
  const [filter, setFilter] = useStatusParam(FILTERS, "REPORTED", "filter");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2" role="tablist">
        {(Object.keys(text.filters) as Filter[]).map((item) => (
          <button key={item} type="button" role="tab" aria-selected={item === filter} onClick={() => setFilter(item)} className={cn("h-9 cursor-pointer px-3.5 text-ui font-medium transition-colors", item === filter ? "bg-primary-light text-primary" : "text-muted-foreground hover:bg-item-hover hover:text-foreground")}>
            {text.filters[item]}
          </button>
        ))}
      </div>
      {filter === "BANS" ? <BanList key="bans" locale={locale} actor={actor} /> : <Queue key={filter} locale={locale} actor={actor} filter={filter} />}
    </div>
  );
}

function Queue({ locale, actor, filter }: { locale: Locale; actor: Actor; filter: "REPORTED" | "HIDDEN" }) {
  const text = strings[locale];
  const list = useCursorList<QueueItem>((cursor) => `/admin/comments?filter=${filter}${cursor ? `&cursor=${cursor}` : ""}`);

  async function act(item: QueueItem, action: "restore" | "delete" | "ban") {
    try {
      if (action === "restore") await api(`/admin/comments/${item.id}/restore`, { method: "POST" });
      if (action === "delete") {
        if (!window.confirm(text.confirmDelete)) return;
        await api(`/admin/comments/${item.id}`, { method: "DELETE" });
      }
      if (action === "ban") {
        const reason = window.prompt(text.banReason) ?? undefined;
        await api(`/admin/comment-bans/${item.author.id}`, { method: "PUT", body: { reason } });
        list.setItems((items) => items?.map((entry) => (entry.author.id === item.author.id ? { ...entry, author: { ...entry.author, banned: true } } : entry)) ?? null);
        toast.success(text.done);
        return;
      }
      list.setItems((items) => items?.filter((entry) => entry.id !== item.id) ?? null);
      toast.success(text.done);
    } catch (cause) {
      toast.error(errorMessage(cause));
    }
  }

  return (
    <>
      <ListState locale={locale} onRetry={list.reload} error={list.error} isLoading={!list.items} isEmpty={list.items?.length === 0} empty={text.emptyQueue} loading="" />
      {list.items && list.items.length > 0 && (
        <ul className="divide-y divide-border border-y border-border">
          {list.items.map((item) => {
            const allowed = canModerateAuthor(actor, item.author);
            return (
              <li key={item.id} className="grid gap-3 py-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-8">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-meta text-muted-foreground">
                    <span className="text-ui font-semibold text-foreground">{item.author.name ?? "—"}</span>
                    <span>{item.author.email}</span>
                    <span>{relativeTime(item.createdAt, locale)}</span>
                    <a href={targetHref(locale, item.target, item.id)} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">
                      {item.target}
                    </a>
                  </p>
                  <CommentMarkdown source={item.body ?? ""} className="comment-body mt-2" />
                  <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-meta">
                    <span className={cn("font-semibold", item.status === "HIDDEN" ? "text-destructive" : "text-warning")}>
                      {text.reports(item.reportCount)}
                      {item.status === "HIDDEN" && ` · ${text.hidden}`}
                    </span>
                    <span className="text-muted-foreground">{[...new Set(item.reasons)].map((reason) => text.reasons[reason]).join(", ")}</span>
                    {item.author.banned && <span className="font-semibold text-destructive">{text.banned}</span>}
                  </p>
                  {item.notes.length > 0 && (
                    <ul className="mt-2 flex flex-col gap-1 text-meta text-muted-foreground">
                      {item.notes.map((note, index) => (
                        <li key={index}>“{note}”</li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="flex flex-wrap items-start gap-2 lg:justify-end" title={allowed ? undefined : text.noRight}>
                  <Button size="sm" variant="outline" disabled={!allowed} onClick={() => act(item, "restore")}>
                    <RotateCcw />
                    {text.restore}
                  </Button>
                  <Button size="sm" variant="destructive" disabled={!allowed} onClick={() => act(item, "delete")}>
                    <Trash2 />
                    {text.delete}
                  </Button>
                  {!item.author.banned && (
                    <Button size="sm" variant="ghost" disabled={!allowed} onClick={() => act(item, "ban")}>
                      <Ban />
                      {text.ban}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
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

function BanList({ locale, actor }: { locale: Locale; actor: Actor }) {
  const text = strings[locale];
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
