"use client";

import { Clock, FileJson, LayoutGrid, Plus, Search, Star } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { boardsApi } from "./api";
import { failToast, InlineConfirm, Swatches } from "./bits";
import { BOARD_COLORS, tileStyle } from "./colors";
import { fold } from "./filter";
import { ImportDialog } from "./import-dialog";
import { SearchHits, useCardSearch } from "./search-dialog";
import { boardStrings, type BoardStrings } from "./strings";
import type { BoardSummary } from "./types";
import { LIMITS } from "./types";

// Trang /me/boards: Đã gắn sao, Xem gần đây (4 bảng mở gần nhất), Tất cả bảng, Bảng đã đóng; ô tìm lọc bảng theo tên và
// tìm thẻ trên mọi bảng; tạo bảng (trống hoặc từ mẫu ôn 6 tuần) và nhập từ JSON.
export function BoardsHome({ locale }: { locale: Locale }) {
  const t = boardStrings(locale);
  const router = useRouter();
  const [boards, setBoards] = useState<BoardSummary[] | null>(null);
  const [query, setQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const hits = useCardSearch(query);

  useEffect(() => {
    boardsApi.list().then(setBoards).catch(() => setBoards([]));
  }, []);

  const update = async (board: BoardSummary, body: Partial<{ starred: boolean; archived: boolean }>) => {
    const previous = boards;
    setBoards((current) => current?.map((other) => (other.id === board.id ? { ...other, ...body } : other)) ?? current);
    try {
      await boardsApi.update(board.id, body);
    } catch (error) {
      setBoards(previous);
      failToast(error, t);
    }
  };
  const remove = async (board: BoardSummary) => {
    try {
      await boardsApi.remove(board.id);
      setBoards((current) => current?.filter((other) => other.id !== board.id) ?? current);
    } catch (error) {
      failToast(error, t);
    }
  };

  if (!boards)
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" aria-busy="true">
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={index} className="h-24" />
        ))}
      </div>
    );

  const open = boards.filter((board) => !board.archived);
  const closed = boards.filter((board) => board.archived);
  const q = fold(query.trim());
  const shown = q ? open.filter((board) => fold(board.title).includes(q)) : open;
  const starred = shown.filter((board) => board.starred);
  const recent = [...shown].filter((board) => board.lastOpenedAt).sort((a, b) => (b.lastOpenedAt ?? "").localeCompare(a.lastOpenedAt ?? "")).slice(0, 4);
  const full = boards.length >= LIMITS.boards;

  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full min-w-0 sm:w-auto sm:max-w-sm sm:flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t.searchBoards} aria-label={t.searchBoards} className="pl-9" />
        </div>
        <Button type="button" onClick={() => setCreateOpen(true)} disabled={full}>
          <Plus />
          {t.createBoard}
        </Button>
        <Button type="button" variant="outline" onClick={() => setImportOpen(true)} disabled={full}>
          <FileJson />
          {t.importJson}
        </Button>
        <span className="text-meta text-muted-foreground tabular-nums">{t.remaining(boards.length, LIMITS.boards)}</span>
      </div>

      {hits && (
        <section className="grid gap-2" aria-label={t.cardsFound}>
          <h2 className="text-label text-muted-foreground">{t.cardsFound}</h2>
          <SearchHits hits={hits} locale={locale} t={t} />
        </section>
      )}

      {open.length === 0 && !q && <p className="text-lead text-muted-foreground">{t.noBoards}</p>}
      {q && shown.length === 0 && <p className="text-ui text-muted-foreground">{t.noMatch}</p>}

      {starred.length > 0 && <Section icon={<Star className="size-4" />} title={t.starred} boards={starred} locale={locale} t={t} onStar={(board) => update(board, { starred: !board.starred })} />}
      {recent.length > 0 && !q && <Section icon={<Clock className="size-4" />} title={t.recent} boards={recent} locale={locale} t={t} onStar={(board) => update(board, { starred: !board.starred })} />}
      {shown.length > 0 && (
        <Section icon={<LayoutGrid className="size-4" />} title={t.all} boards={shown} locale={locale} t={t} onStar={(board) => update(board, { starred: !board.starred })}>
          {!q && !full && (
            <li>
              <button type="button" className="flex h-24 w-full items-center justify-center rounded-[10px] border border-dashed border-border-strong text-ui text-muted-foreground transition-colors hover:bg-item-hover hover:text-foreground" onClick={() => setCreateOpen(true)}>
                {t.createBoard}
              </button>
            </li>
          )}
        </Section>
      )}

      {closed.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer text-label text-muted-foreground">
            {t.closed} ({closed.length})
          </summary>
          <ul className="mt-3 grid gap-2">
            {closed.map((board) => (
              <li key={board.id} className="flex flex-wrap items-center gap-3 border border-border bg-card p-3">
                <span className="size-6 shrink-0 rounded-[6px]" style={tileStyle(board.color)} aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-ui font-semibold">{board.title}</span>
                <Button type="button" variant="secondary" size="sm" onClick={() => update(board, { archived: false })}>
                  {t.reopen}
                </Button>
                <InlineConfirm label={t.deleteBoard} question={t.deleteBoardConfirm} confirmLabel={t.confirmDelete} cancelLabel={t.cancel} onConfirm={() => remove(board)} />
              </li>
            ))}
          </ul>
        </details>
      )}

      <CreateBoardDialog open={createOpen} onOpenChange={setCreateOpen} locale={locale} t={t} onCreated={(board) => router.push(localePath(locale, `/me/boards/${board.id}/`))} />
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} t={t} onImported={(board) => router.push(localePath(locale, `/me/boards/${board.id}/`))} />
    </div>
  );
}

function Section({ icon, title, boards, locale, t, onStar, children }: { icon: React.ReactNode; title: string; boards: BoardSummary[]; locale: Locale; t: BoardStrings; onStar: (board: BoardSummary) => void; children?: React.ReactNode }) {
  return (
    <section className="grid gap-3">
      <h2 className="flex items-center gap-2 text-item text-foreground">
        {icon}
        {title}
      </h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {boards.map((board) => (
          <li key={board.id} className="group/tile relative">
            <Link href={localePath(locale, `/me/boards/${board.id}/`)} className="flex h-24 items-start rounded-[10px] border border-border p-3 text-ui font-semibold text-foreground outline-none transition-colors hover:border-border-strong focus-visible:ring-3 focus-visible:ring-ring/50" style={tileStyle(board.color)}>
              <span className="line-clamp-2 pr-7 break-words">{board.title}</span>
            </Link>
            <button
              type="button"
              aria-pressed={board.starred}
              aria-label={`${board.starred ? t.unstar : t.star}: ${board.title}`}
              className={cn("absolute right-2 bottom-2 flex size-7 items-center justify-center rounded-[6px] text-muted-foreground hover:bg-card/60 hover:text-foreground", !board.starred && "opacity-0 group-hover/tile:opacity-100 focus-visible:opacity-100 max-lg:opacity-100")}
              onClick={() => onStar(board)}
            >
              <Star className={cn("size-4", board.starred && "fill-yellow-400 text-yellow-400")} />
            </button>
          </li>
        ))}
        {children}
      </ul>
    </section>
  );
}

function CreateBoardDialog({ open, onOpenChange, locale, t, onCreated }: { open: boolean; onOpenChange: (open: boolean) => void; locale: Locale; t: BoardStrings; onCreated: (board: BoardSummary) => void }) {
  const [title, setTitle] = useState("");
  const [color, setColor] = useState<string>("blue");
  const [template, setTemplate] = useState<"blank" | "study-6w">("blank");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!title.trim()) return;
    setBusy(true);
    try {
      onCreated(await boardsApi.create({ title: title.trim(), color, template, locale }));
    } catch (error) {
      failToast(error, t);
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogTitle>{t.createBoard}</DialogTitle>
        <DialogDescription className="sr-only">{t.lead}</DialogDescription>
        <div className="flex h-28 items-start rounded-[10px] border border-border p-3 text-ui font-semibold text-foreground" style={tileStyle(color)} aria-hidden="true">
          <span className="truncate">{title || " "}</span>
          <span className="mt-8 ml-auto grid grid-cols-3 gap-1.5">
            {[0, 1, 2].map((index) => (
              <span key={index} className="h-10 w-8 rounded-[4px] bg-card shadow-[0_1px_1px_rgb(0_0_0/0.08)]" />
            ))}
          </span>
        </div>
        <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
          <label className="grid gap-1 text-label text-muted-foreground">
            {t.boardTitle}
            <Input autoFocus required value={title} maxLength={LIMITS.title} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <div className="grid gap-1.5">
            <p className="text-label text-muted-foreground">{t.background}</p>
            <Swatches colors={BOARD_COLORS} value={color} onChange={setColor} kind="board" label={t.background} />
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-label text-muted-foreground">{t.template}</legend>
            {(["blank", "study-6w"] as const).map((key) => (
              <label key={key} className={cn("flex cursor-pointer gap-3 border p-3", template === key ? "border-primary bg-primary/5" : "border-border")}>
                <input type="radio" name="template" className="mt-1 accent-primary" checked={template === key} onChange={() => setTemplate(key)} />
                <span>
                  <span className="block text-ui font-semibold text-foreground">{t.templates[key]}</span>
                  <span className="block text-meta text-muted-foreground">{t.templateHint[key]}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <Button type="submit" disabled={busy || !title.trim()}>
            {busy ? t.creating : t.create}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
