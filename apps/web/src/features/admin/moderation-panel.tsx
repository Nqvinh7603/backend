"use client";

import { Ban, Check, ExternalLink, Eye, RotateCcw, Trash2, UserX, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, type Contribution, type CursorPage, type Page } from "@/features/api/client";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { useUrlParams } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { useAdminSummary } from "./admin-summary";
import { ContributionReviewSheet } from "./contribution-review-sheet";
import { CONTENT_DEFAULTS, CONTENT_STATUSES, CONTENT_TYPES, mergePinned, moderationSources, readModerationView, type ContentStatus, type ContentType } from "./admin-filters";
import { BanList, commentStrings, targetHref, type QueueItem } from "./comment-bans";
import { EmptyRow, FilterSelect, SkeletonRows, TablePagination } from "./data-table";
import { LoadError } from "./list-states";
import { StatusBadge } from "./order-detail-sheet";
import { canModerateAuthor, has, type Actor } from "./rbac";
import { adminStrings } from "./strings";
import { ALL_ROWS, FETCH_ALL_SIZE, pageCount, readPaging } from "./table-state";
import { errorMessage } from "./use-resource";

const COLUMNS = 6;

const TEXT = {
  vi: {
    type: "Loại",
    types: { all: "Tất cả", comment: "Bình luận", contribution: "Đóng góp" } satisfies Record<ContentType, string>,
    status: "Trạng thái",
    statuses: { all: "Tất cả", action: "Cần xử lý" } satisfies Record<ContentStatus, string>,
    columns: { kind: "Loại", body: "Nội dung", author: "Người viết", status: "Trạng thái", created: "Tạo lúc" },
    kinds: { comment: "Bình luận", QUESTION: "Câu hỏi", FEEDBACK: "Góp ý", POST: "Bài viết" },
    program: "Chương trình",
    open: "Xem & duyệt",
    view: "Xem",
    commentStatus: { VISIBLE: "Đang hiện", HIDDEN: "Đang ẩn", DELETED: "Đã xoá" },
    reported: (n: number) => `${n} báo cáo`,
    summary: (total: string, pinned: number) => (pinned ? `${total} dòng · ${pinned} cần xử lý được ghim lên đầu` : `${total} dòng · mới nhất trước`),
    empty: "Không có bình luận hay đóng góp nào khớp bộ lọc.",
    bans: "Người bị chặn",
    bansBody: "Người không được bình luận nữa. Bỏ chặn để họ bình luận lại.",
    rejectNote: "Ghi chú cho người gửi (không bắt buộc)",
  },
  en: {
    type: "Type",
    types: { all: "All", comment: "Comments", contribution: "Contributions" } satisfies Record<ContentType, string>,
    status: "Status",
    statuses: { all: "All", action: "Needs action" } satisfies Record<ContentStatus, string>,
    columns: { kind: "Type", body: "Content", author: "Author", status: "Status", created: "Created" },
    kinds: { comment: "Comment", QUESTION: "Question", FEEDBACK: "Feedback", POST: "Post" },
    program: "Program",
    open: "Review",
    view: "View",
    commentStatus: { VISIBLE: "Visible", HIDDEN: "Hidden", DELETED: "Deleted" },
    reported: (n: number) => `${n} ${n === 1 ? "report" : "reports"}`,
    summary: (total: string, pinned: number) => (pinned ? `${total} rows · ${pinned} needing action pinned on top` : `${total} rows · newest first`),
    empty: "No comment or contribution matches these filters.",
    bans: "Banned people",
    bansBody: "People who can no longer comment. Unban to let them comment again.",
    rejectNote: "Note for the sender (optional)",
  },
} satisfies Record<Locale, unknown>;

type Row = { key: string; pinned: boolean; createdAt: string } & ({ kind: "comment"; comment: QueueItem } | { kind: "contribution"; contribution: Contribution });

// Mọi bình luận (?filter=ALL, bị báo cáo trước) hay chỉ bình luận bị báo cáo, tới FETCH_ALL_SIZE dòng.
async function loadComments(onlyReported: boolean): Promise<QueueItem[]> {
  const rows: QueueItem[] = [];
  let cursor: string | null | undefined = null;
  do {
    const page: CursorPage<QueueItem> = await api<CursorPage<QueueItem>>(`/admin/comments?filter=${onlyReported ? "REPORTED" : "ALL"}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
    rows.push(...page.items);
    cursor = page.items.length ? page.nextCursor : null;
  } while (cursor && rows.length < FETCH_ALL_SIZE);
  return rows;
}

// Mọi đóng góp (không lọc trạng thái: chờ duyệt đứng đầu) hay chỉ chờ duyệt; API trả trang cỡ cố định.
async function loadContributions(onlyPending: boolean): Promise<Contribution[]> {
  const rows: Contribution[] = [];
  for (let index = 0; ; index++) {
    const page = await api<Page<Contribution>>(`/admin/contributions?page=${index}${onlyPending ? "&status=PENDING" : ""}`);
    rows.push(...page.items);
    if (!page.items.length || rows.length >= page.total || rows.length >= FETCH_ALL_SIZE) return rows;
  }
}

// Bảng Nội dung › Bình luận & đóng góp (06/12/2026, phương án A): bình luận (comments.moderate) và đóng góp
// (contributions.review) trong một bảng, mặc định Tất cả, mới nhất trước; bị báo cáo / chờ duyệt ghim đầu, nền hổ phách,
// nút xử lý ngay trên dòng. Lọc ?type= và ?status=action trong URL; 50 dòng một trang (‹ 1 2 3 ›). Người bị chặn bình luận
// mở ở ngăn bên phải. Mỗi loại chỉ tải khi người xem có quyền của nó; luật hạng chép từ API để tắt nút vô dụng.
export function ModerationPanel({ locale, actor }: { locale: Locale; actor: Actor }) {
  const t = TEXT[locale];
  const c = commentStrings[locale];
  const admin = adminStrings(locale).contributions;
  const [params, setParams] = useUrlParams();
  const view = readModerationView(params);
  const can = { comments: has(actor, "comments.moderate"), contributions: has(actor, "contributions.review") };
  const sources = moderationSources(view, can);
  const summary = useAdminSummary();
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<{ key: string; rows: Row[]; error?: string } | null>(null);
  const [showBans, setShowBans] = useState(false);
  const [reviewing, setReviewing] = useState<Contribution | null>(null);
  const onlyAction = view.status === "action";
  const key = `${sources.comments}:${sources.contributions}:${onlyAction}:${version}`;
  const latest = useRef(key);

  useEffect(() => {
    const requestKey = `${sources.comments}:${sources.contributions}:${onlyAction}:${version}`;
    latest.current = requestKey;
    Promise.all([sources.comments ? loadComments(onlyAction) : Promise.resolve([]), sources.contributions ? loadContributions(onlyAction) : Promise.resolve([])]).then(
      ([comments, contributions]) => {
        if (latest.current !== requestKey) return;
        const rows = mergePinned<Row>(
          comments.map((comment) => ({ key: `c${comment.id}`, kind: "comment", comment, pinned: comment.reportCount > 0, createdAt: comment.createdAt })),
          contributions.map((contribution) => ({ key: `k${contribution.id}`, kind: "contribution", contribution, pinned: contribution.status === "PENDING", createdAt: contribution.createdAt })),
        );
        setState({ key: requestKey, rows });
      },
      (cause: unknown) => latest.current === requestKey && setState((previous) => ({ key: requestKey, rows: previous?.rows ?? [], error: errorMessage(cause) })),
    );
  }, [sources.comments, sources.contributions, onlyAction, version]);

  const reload = () => {
    setVersion((value) => value + 1);
    summary.reload();
  };

  async function act(run: () => Promise<unknown>) {
    try {
      await run();
      toast.success(c.done);
      reload();
    } catch (cause) {
      toast.error(errorMessage(cause));
    }
  }

  function commentAction(item: QueueItem, action: "restore" | "delete" | "ban") {
    if (action === "restore") return act(() => api(`/admin/comments/${item.id}/restore`, { method: "POST" }));
    if (action === "delete") return window.confirm(c.confirmDelete) && act(() => api(`/admin/comments/${item.id}`, { method: "DELETE" }));
    // Bấm Huỷ ở hộp hỏi lý do thì thôi, không chặn.
    const reason = window.prompt(c.banReason);
    if (reason !== null) void act(() => api(`/admin/comment-bans/${item.author.id}`, { method: "PUT", body: { reason: reason || undefined } }));
  }

  function review(item: Contribution, status: "ACCEPTED" | "REJECTED") {
    const note = status === "REJECTED" ? window.prompt(t.rejectNote) : "";
    if (note !== null) void act(() => api(`/admin/contributions/${item.id}`, { method: "PATCH", body: { status, note: note || undefined } }));
  }

  const current = state?.key === key ? state : null;
  const rows = (current ?? state)?.rows ?? [];
  const isLoading = !current;
  const pinnedCount = rows.filter((row) => row.pinned).length;
  // Hai nguồn (bình luận, đóng góp) gộp và sắp ở trình duyệt, mỗi nguồn tối đa FETCH_ALL_SIZE dòng; trang và cỡ trang
  // vẫn trong URL (?page=&size=) như bảng Người dùng, chỉ cắt ở đây.
  const paging = readPaging(params);
  const page = Math.min(paging.page, pageCount(rows.length, paging.size));
  const visible = paging.size === ALL_ROWS ? rows : rows.slice((page - 1) * paging.size, page * paging.size);
  const setFilter = (change: Record<string, string>) => setParams({ ...change, page: null }, "push", CONTENT_DEFAULTS);
  // Người chỉ có một trong hai quyền: ô Loại chỉ bày loại của mình.
  const typeOptions = CONTENT_TYPES.filter((type) => type === "all" || (type === "comment" ? can.comments : can.contributions));
  const number = new Intl.NumberFormat(intlLocale(locale));
  const time = new Intl.DateTimeFormat(intlLocale(locale), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const hasFilters = view.type !== "all" || view.status !== "all";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {typeOptions.length > 2 && <FilterSelect label={t.type} value={view.type} onChange={(type) => setFilter({ type })} options={typeOptions.map((type) => ({ value: type, label: t.types[type] }))} />}
        <FilterSelect label={t.status} value={view.status} onChange={(status) => setFilter({ status })} options={CONTENT_STATUSES.map((status) => ({ value: status, label: t.statuses[status] }))} />
        {can.comments && (
          <Button variant="outline" size="sm" className="h-9" onClick={() => setShowBans(true)}>
            <UserX aria-hidden />
            {t.bans}
          </Button>
        )}
        {current && <span className="ml-auto text-meta text-muted-foreground tabular-nums">{t.summary(number.format(rows.length), pinnedCount)}</span>}
      </div>

      {current?.error && <LoadError locale={locale} message={current.error} onRetry={reload} />}

      <div className="border border-border bg-card">
        <Table className="min-w-[60rem] table-fixed">
          <TableHeader className="bg-muted/50 [&_tr]:border-b-0">
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-28 pl-4">{t.columns.kind}</TableHead>
              <TableHead>{t.columns.body}</TableHead>
              <TableHead className="w-48">{t.columns.author}</TableHead>
              <TableHead className="w-36">{t.columns.status}</TableHead>
              <TableHead className="w-28">{t.columns.created}</TableHead>
              <TableHead className="w-64 pr-4" />
            </TableRow>
          </TableHeader>
          <TableBody aria-busy={isLoading} className={cn("transition-opacity", isLoading && state && "opacity-60")}>
            {!state && <SkeletonRows columns={COLUMNS} />}
            {current && !current.error && rows.length === 0 && <EmptyRow locale={locale} columns={COLUMNS} message={t.empty} onClear={hasFilters ? () => setParams({ type: null, status: null, page: null }, "push") : undefined} />}
            {visible.map((row) => (
              <TableRow key={row.key} className={cn("align-top", row.pinned && "bg-warning-bg/40 hover:bg-warning-bg/60")}>
                {row.kind === "comment" ? (
                  <CommentCells locale={locale} item={row.comment} pinned={row.pinned} actor={actor} time={time} onAction={commentAction} />
                ) : (
                  <ContributionCells locale={locale} item={row.contribution} pinned={row.pinned} time={time} labels={admin} onReview={review} onOpen={setReviewing} />
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {current && rows.length > 0 && <TablePagination locale={locale} page={page} size={paging.size} shown={visible.length} total={rows.length} onPage={(next) => setParams({ page: next }, "push", CONTENT_DEFAULTS)} onSize={(next) => setParams({ size: next, page: null }, "push", CONTENT_DEFAULTS)} />}

      <ContributionReviewSheet
        locale={locale}
        item={reviewing}
        onClose={() => setReviewing(null)}
        onChanged={() => {
          setReviewing(null);
          reload();
        }}
      />

      <Sheet open={showBans} onOpenChange={setShowBans}>
        <SheetContent className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[25rem]">
          <div className="border-b border-border px-5 pt-5 pb-4 pr-14">
            <SheetTitle className="text-item">{t.bans}</SheetTitle>
            <SheetDescription className="text-meta">{t.bansBody}</SheetDescription>
          </div>
          <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-5 py-4">{showBans && <BanList locale={locale} actor={actor} />}</div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function CommentCells({ locale, item, pinned, actor, time, onAction }: { locale: Locale; item: QueueItem; pinned: boolean; actor: Actor; time: Intl.DateTimeFormat; onAction: (item: QueueItem, action: "restore" | "delete" | "ban") => void }) {
  const t = TEXT[locale];
  const c = commentStrings[locale];
  const allowed = canModerateAuthor(actor, item.author);
  const status = item.reportCount > 0 ? t.reported(item.reportCount) + (item.status === "HIDDEN" ? ` · ${t.commentStatus.HIDDEN}` : "") : t.commentStatus[item.status];
  const reasons = [...new Set(item.reasons)].map((reason) => c.reasons[reason]).join(", ");
  return (
    <>
      <TableCell className="py-3 pl-4 text-ui whitespace-nowrap text-muted-foreground">{t.kinds.comment}</TableCell>
      <TableCell className="whitespace-normal">
        <p className="line-clamp-2 text-ui text-foreground" title={item.body}>{item.body}</p>
        <p className="mt-1 flex min-w-0 items-center gap-3 text-meta text-muted-foreground">
          <a href={targetHref(locale, item.target, item.id)} target="_blank" rel="noreferrer" className="inline-flex min-w-0 items-center gap-1 font-medium text-primary hover:underline">
            <span className="truncate">{item.target}</span>
            <ExternalLink className="size-3 shrink-0" aria-hidden />
          </a>
          {reasons && <span className="truncate">{reasons}</span>}
        </p>
      </TableCell>
      <TableCell className="whitespace-normal">
        <p className="truncate text-ui text-foreground">{item.author.name ?? "—"}</p>
        <p className="truncate text-meta text-muted-foreground">
          {item.author.email}
          {item.author.banned && <span className="ml-1 font-semibold text-destructive">· {c.banned}</span>}
        </p>
      </TableCell>
      <TableCell>
        <StatusBadge status={item.status} label={status} isAction={pinned} />
      </TableCell>
      <TableCell className="text-ui whitespace-nowrap text-muted-foreground tabular-nums">{time.format(new Date(item.createdAt))}</TableCell>
      <TableCell className="pr-4">
        <div className="flex flex-wrap justify-end gap-2" title={allowed ? undefined : c.noRight}>
          {pinned && (
            <Button size="sm" variant="outline" disabled={!allowed} onClick={() => onAction(item, "restore")}>
              <RotateCcw aria-hidden />
              {c.restore}
            </Button>
          )}
          <Button size="sm" variant={pinned ? "destructive" : "ghost"} disabled={!allowed} onClick={() => onAction(item, "delete")}>
            <Trash2 aria-hidden />
            {c.delete}
          </Button>
          {pinned && !item.author.banned && (
            <Button size="sm" variant="ghost" disabled={!allowed} aria-label={c.ban} title={c.ban} onClick={() => onAction(item, "ban")}>
              <Ban aria-hidden />
            </Button>
          )}
        </div>
      </TableCell>
    </>
  );
}

// Đóng góp trong chương trình (program): duyệt trong ngăn bên phải (đủ nội dung, gợi ý trùng, checklist, lý do từ chối,
// slug sau khi nhận). Góp ý / đề xuất dưới bài giữ nút Nhận / Từ chối ngay trên dòng như cũ; tên mở ngăn để đọc đủ.
function ContributionCells({ locale, item, pinned, time, labels, onReview, onOpen }: { locale: Locale; item: Contribution; pinned: boolean; time: Intl.DateTimeFormat; labels: ReturnType<typeof adminStrings>["contributions"]; onReview: (item: Contribution, status: "ACCEPTED" | "REJECTED") => void; onOpen: (item: Contribution) => void }) {
  const t = TEXT[locale];
  const status = item.status === "PENDING" ? labels.pending : item.status === "ACCEPTED" ? labels.accepted : labels.rejected;
  return (
    <>
      <TableCell className="py-3 pl-4 text-ui whitespace-nowrap text-muted-foreground">{t.kinds[item.type]}</TableCell>
      <TableCell className="whitespace-normal">
        <button type="button" onClick={() => onOpen(item)} className="block max-w-full cursor-pointer truncate text-left text-ui font-medium text-foreground hover:text-primary hover:underline" title={item.title}>
          {item.title}
        </button>
        {item.program && (
          <p className="mt-0.5 truncate text-meta text-muted-foreground">
            <span className="font-semibold text-primary">{t.program}</span>
            {item.topic && <span className="font-mono"> · {item.topic}</span>}
            {item.contentSlug && <span className="font-mono"> · {item.contentSlug}</span>}
          </p>
        )}
        {item.body && <p className="mt-0.5 line-clamp-2 text-meta text-muted-foreground" title={item.body}>{item.body}</p>}
        {item.postSlug && (
          <p className="mt-1 truncate text-meta text-muted-foreground">
            {labels.post}: <span className="font-mono">{item.postSlug}</span>
          </p>
        )}
      </TableCell>
      <TableCell className="whitespace-normal">
        <p className="truncate text-ui text-foreground">{item.authorName ?? "—"}</p>
        {item.authorEmail && <p className="truncate text-meta text-muted-foreground">{item.authorEmail}</p>}
      </TableCell>
      <TableCell>
        <StatusBadge status={item.status} label={status} isAction={pinned} />
      </TableCell>
      <TableCell className="text-ui whitespace-nowrap text-muted-foreground tabular-nums">{time.format(new Date(item.createdAt))}</TableCell>
      <TableCell className="pr-4">
        {item.program ? (
          <div className="flex justify-end">
            <Button size="sm" variant={item.status === "PENDING" ? "default" : "ghost"} onClick={() => onOpen(item)}>
              <Eye aria-hidden />
              {item.status === "PENDING" ? t.open : t.view}
            </Button>
          </div>
        ) : item.status === "PENDING" && (
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" onClick={() => onReview(item, "ACCEPTED")}>
              <Check aria-hidden />
              {labels.accept}
            </Button>
            <Button size="sm" variant="outline" onClick={() => onReview(item, "REJECTED")}>
              <X aria-hidden />
              {labels.reject}
            </Button>
          </div>
        )}
      </TableCell>
    </>
  );
}
