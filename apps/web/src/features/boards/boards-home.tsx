"use client";

import { AlarmClock, CalendarClock, Clock, FileJson, LayoutGrid, Plus, Search, Star } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PageStage, StageBody, StagePage } from "@/components/page-stage";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { boardsApi } from "./api";
import { failToast, InlineConfirm, Swatches } from "./bits";
import { BOARD_COLORS, boardCover, boardHex, tileStyle } from "./colors";
import { fold, todayIso } from "./filter";
import { ImportDialog } from "./import-dialog";
import { dayMonth, dueText, dueTone, openedText, type DueTone } from "./overview";
import { cardHref, SearchHits, useCardSearch } from "./search-dialog";
import { boardStrings, type BoardStrings } from "./strings";
import type { BoardSummary, DueCard } from "./types";
import { LIMITS } from "./types";
import "./boards-home.css";

type BoardTemplate = "blank" | "study-6w";

// Trang /me/boards: Sắp đến hạn (4 thẻ gần hạn nhất của mọi bảng), Tất cả bảng (gắn sao lên đầu; mỗi ô có số thẻ,
// x/y xong, quá hạn hoặc hạn gần nhất, lần mở gần nhất), Bảng đã đóng; ô tìm lọc bảng theo tên và
// tìm thẻ trên mọi bảng; tạo bảng (trống hoặc từ mẫu ôn 6 tuần) và nhập từ JSON.
export function BoardsHome({ locale }: { locale: Locale }) {
  const t = boardStrings(locale);
  const router = useRouter();
  const [boards, setBoards] = useState<BoardSummary[] | null>(null);
  const [due, setDue] = useState<DueCard[] | null>(null);
  const [query, setQuery] = useState("");
  // Mẫu đang chọn khi mở hộp tạo bảng; null là đang đóng.
  const [creating, setCreating] = useState<BoardTemplate | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const hits = useCardSearch(query);

  useEffect(() => {
    boardsApi.list().then(setBoards).catch(() => setBoards([]));
    boardsApi.due().then(setDue).catch(() => setDue([]));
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
      <StagePage className="bh">
        <BoardsStage key="wait" t={t} left={null} count={0} overdue={0} aside={<div className="bh-aside" />} />
        <StageBody key="wait-body">
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
            {[0, 1, 2].map((index) => (
              <Skeleton key={index} className="h-56 rounded-2xl" />
            ))}
          </div>
        </StageBody>
      </StagePage>
    );

  const open = boards.filter((board) => !board.archived);
  const closed = boards.filter((board) => board.archived);
  const q = fold(query.trim());
  const shown = q ? open.filter((board) => fold(board.title).includes(q)) : open;
  // Bảng gắn sao lên đầu, còn lại giữ thứ tự của người dùng.
  const ordered = [...shown.filter((board) => board.starred), ...shown.filter((board) => !board.starred)];
  const today = todayIso();
  const full = boards.length >= LIMITS.boards;

  const left = open.reduce((sum, board) => sum + board.cardCount - board.doneCount, 0);
  const overdue = open.reduce((sum, board) => sum + board.overdueCount, 0);

  return (
    <StagePage className="bh">
      <BoardsStage key="boards" t={t} left={left} count={open.length} overdue={overdue} aside={open.length > 0 ? <DueStrip cards={due} today={today} locale={locale} t={t} /> : <EmptyBoard />}>
        <button type="button" className="ps-action disabled:opacity-50" onClick={() => setCreating("blank")} disabled={full}>
          <Plus className="size-5" aria-hidden="true" />
          {t.createBoard}
        </button>
        <Button type="button" variant="outline" size="lg" className="h-12 px-3.5" onClick={() => setImportOpen(true)} disabled={full}>
          <FileJson />
          {t.importJson}
        </Button>
      </BoardsStage>
      <StageBody key="boards-body" className="grid content-start gap-7">
        {boards.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full min-w-0 sm:w-auto sm:max-w-sm sm:flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t.searchBoards} aria-label={t.searchBoards} className="pl-9" />
            </div>
            <span className="text-meta text-muted-foreground tabular-nums">{t.remaining(boards.length, LIMITS.boards)}</span>
          </div>
        )}

        {hits && (
          <section className="grid gap-2" aria-label={t.cardsFound}>
            <h2 className="text-label text-muted-foreground">{t.cardsFound}</h2>
            <SearchHits hits={hits} locale={locale} t={t} />
          </section>
        )}

        {boards.length === 0 && (
          <ul className="grid gap-3.5 sm:grid-cols-2">
            {([["study-6w", "blue"], ["blank", "teal"]] as const).map(([template, color]) => (
              <li key={template}>
                <button type="button" className="bh-start" style={{ "--hue": boardHex(color) } as React.CSSProperties} onClick={() => setCreating(template)}>
                  <span className="text-heading">{t.templates[template]}</span>
                  <span className="max-w-md text-lead">{t.templateHint[template]}</span>
                  <Plus className="size-6" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {q && shown.length === 0 && <p className="text-ui text-muted-foreground">{t.noMatch}</p>}

        {shown.length > 0 && (
          <Section icon={<LayoutGrid className="size-5" aria-hidden="true" />} title={t.all} boards={ordered} today={today} locale={locale} t={t} onStar={(board) => update(board, { starred: !board.starred })}>
            {!q && !full && (
              <li>
                <button type="button" className="flex h-full min-h-48 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-border-strong text-item text-foreground transition-colors hover:bg-item-hover" onClick={() => setCreating("blank")}>
                  <Plus className="size-4" aria-hidden="true" />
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
                <li key={board.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-3">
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

        <CreateBoardDialog key={creating} open={creating !== null} initialTemplate={creating ?? "blank"} onOpenChange={(value) => !value && setCreating(null)} locale={locale} t={t} onCreated={(board) => router.push(localePath(locale, `/me/boards/${board.id}/`))} />
        <ImportDialog open={importOpen} onOpenChange={setImportOpen} t={t} onImported={(board) => router.push(localePath(locale, `/me/boards/${board.id}/`))} />
      </StageBody>
    </StagePage>
  );
}

// Đầu trang: số thẻ còn lại của mọi bảng đang mở. Bên phải là bốn thẻ gần hạn nhất; chưa có bảng nào thì là hình một bảng ba cột.
function BoardsStage({ t, left, count, overdue, aside, children }: { t: BoardStrings; left: number | null; count: number; overdue: number; aside: React.ReactNode; children?: React.ReactNode }) {
  const isEmpty = left !== null && count === 0;
  return (
    <PageStage labelledBy="boards-title" aside={aside}>
      <h1 id="boards-title" className={isEmpty ? "ps-title" : "text-subhead"}>
        {t.title}
      </h1>
      {!isEmpty && (
        <p className="bh-big">
          <span className={cn("ps-big", left === null && "opacity-15")}>{left ?? 0}</span>
          <span className="ps-unit">{left === null ? "" : t.cardsLeft(count)}</span>
        </p>
      )}
      <p className="ps-text">{isEmpty ? t.noBoards : overdue > 0 ? `${t.overdueCount(overdue)}. ${t.lead}` : t.lead}</p>
      <div className="mt-4 flex min-h-12 flex-wrap items-center gap-2">{children}</div>
    </PageStage>
  );
}

function EmptyBoard() {
  return (
    <div className="bh-aside bh-empty" aria-hidden="true">
      {[3, 2, 1].map((cards) => (
        <span key={cards}>
          {Array.from({ length: cards }, (_, index) => (
            <span key={index} />
          ))}
        </span>
      ))}
    </div>
  );
}

// Dải "Sắp đến hạn": tối đa 4 thẻ chưa xong của mọi bảng, quá hạn trước (đỏ), rồi hôm nay/ngày mai (vàng), rồi xa hơn.
function DueStrip({ cards, today, locale, t }: { cards: DueCard[] | null; today: string; locale: Locale; t: BoardStrings }) {
  return (
    <section className="bh-aside" aria-labelledby="due-soon">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 id="due-soon" className="flex items-center gap-2 text-subhead">
          <CalendarClock className="size-5" aria-hidden="true" />
          {t.dueSoon}
        </h2>
        <span className="text-ui text-muted-foreground">{t.dueSoonHint}</span>
      </div>
      {!cards ? null : cards.length === 0 ? (
        <p className="mt-3 text-lead">{t.nothingDue}</p>
      ) : (
        <ul className="bh-due">
          {cards.map((card) => (
            <li key={card.cardId} className="min-w-0">
              <Link href={cardHref(locale, card)} className="bh-due-card">
                <span className="line-clamp-2 text-item wrap-anywhere">{card.title}</span>
                <span className="flex min-w-0 items-center gap-2 text-ui text-muted-foreground">
                  <span className="bh-dot" style={boardCover(card.boardColor)} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{card.boardTitle}</span>
                  <DuePill tone={dueTone(card.dueDate, today)}>{dueText(card.dueDate, today, locale)}</DuePill>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function DuePill({ tone, icon, children }: { tone: DueTone; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2 text-tag tabular-nums",
        tone === "overdue" && "bg-destructive/12 text-destructive",
        tone === "soon" && "bg-warning-bg text-warning",
        tone === "later" && "bg-secondary text-foreground",
      )}
    >
      {icon}
      {children}
    </span>
  );
}

function Section({ icon, title, boards, today, locale, t, onStar, children }: { icon: React.ReactNode; title: string; boards: BoardSummary[]; today: string; locale: Locale; t: BoardStrings; onStar: (board: BoardSummary) => void; children?: React.ReactNode }) {
  return (
    <section className="grid gap-3">
      <h2 className="flex items-center gap-2 text-heading text-foreground">
        {icon}
        {title}
      </h2>
      <ul className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 min-[110rem]:grid-cols-4">
        {boards.map((board) => (
          <li key={board.id} className="group/tile relative">
            <Link href={localePath(locale, `/me/boards/${board.id}/`)} className="bh-board outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
              <span className="bh-cover" style={{ ...tileStyle(board.color), "--hue": boardHex(board.color) } as React.CSSProperties}>
                <span className="line-clamp-2 pr-8 text-subhead wrap-anywhere">{board.title}</span>
                <BoardDrawing board={board} />
              </span>
              <BoardStats board={board} today={today} locale={locale} t={t} />
            </Link>
            <button
              type="button"
              aria-pressed={board.starred}
              aria-label={`${board.starred ? t.unstar : t.star}: ${board.title}`}
              className={cn("absolute top-2 right-2 flex size-7 items-center justify-center rounded-md text-foreground hover:bg-foreground/10", !board.starred && "opacity-0 group-hover/tile:opacity-100 focus-visible:opacity-100 max-lg:opacity-100")}
              onClick={() => onStar(board)}
            >
              <Star className={cn("size-4", board.starred && "fill-amber-400 text-amber-500")} />
            </button>
          </li>
        ))}
        {children}
      </ul>
    </section>
  );
}

// Hình thu nhỏ của chính bảng đó: cột còn lại và cột đã xong, năm thẻ chia theo tỉ lệ thật. Chưa xong hết thì luôn còn ít nhất một thẻ
// ở cột trái, đã xong một việc thì có ít nhất một thẻ ở cột phải.
function BoardDrawing({ board }: { board: BoardSummary }) {
  if (board.cardCount === 0) return null;
  const share = Math.round((board.doneCount / board.cardCount) * 5);
  const done = board.doneCount === board.cardCount ? 5 : Math.min(4, Math.max(board.doneCount > 0 ? 1 : 0, share));
  return (
    <span className="bh-drawing" aria-hidden="true">
      {[5 - done, done].map((cards, column) => (
        <span key={column} data-done={column === 1 || undefined}>
          {Array.from({ length: cards }, (_, index) => (
            <span key={index} />
          ))}
        </span>
      ))}
    </span>
  );
}

// Chân ô bảng: số thẻ, x/y xong kèm thanh tiến độ; quá hạn (đỏ) hoặc hạn gần nhất; lần mở gần nhất.
function BoardStats({ board, today, locale, t }: { board: BoardSummary; today: string; locale: Locale; t: BoardStrings }) {
  const opened = <span className="ml-auto truncate">{openedText(board.lastOpenedAt, today, locale)}</span>;
  if (board.cardCount === 0)
    return (
      <span className="flex items-center gap-2 p-3 text-meta text-muted-foreground">
        <span>{t.noCardsYet}</span>
        {opened}
      </span>
    );
  const percent = Math.round((board.doneCount / board.cardCount) * 100);
  return (
    <span className="grid gap-2 p-3 text-meta text-muted-foreground tabular-nums">
      <span className="flex justify-between gap-2">
        <span>{t.cardCount(board.cardCount)}</span>
        <span>{t.doneOf(board.doneCount, board.cardCount)}</span>
      </span>
      <span className="h-1 overflow-hidden rounded-full bg-secondary" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={t.doneOf(board.doneCount, board.cardCount)}>
        <span className="block h-full bg-primary" style={{ width: `${percent}%` }} />
      </span>
      <span className="flex min-h-6 items-center gap-2">
        {board.overdueCount > 0 ? (
          <DuePill tone="overdue" icon={<AlarmClock className="size-3.5" aria-hidden="true" />}>
            {t.overdueCount(board.overdueCount)}
          </DuePill>
        ) : board.nextDue ? (
          <DuePill tone={dueTone(board.nextDue, today)} icon={<Clock className="size-3.5" aria-hidden="true" />}>
            {t.dueOn(dayMonth(board.nextDue, locale))}
          </DuePill>
        ) : (
          <span>{t.noDue}</span>
        )}
        {opened}
      </span>
    </span>
  );
}

function CreateBoardDialog({ open, initialTemplate, onOpenChange, locale, t, onCreated }: { open: boolean; initialTemplate: BoardTemplate; onOpenChange: (open: boolean) => void; locale: Locale; t: BoardStrings; onCreated: (board: BoardSummary) => void }) {
  const [title, setTitle] = useState("");
  const [color, setColor] = useState<string>("blue");
  const [template, setTemplate] = useState<BoardTemplate>(initialTemplate);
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
        <div className="flex h-28 items-start rounded-xl border border-border p-3 text-ui font-semibold text-foreground" style={tileStyle(color)} aria-hidden="true">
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
              <label key={key} className={cn("flex cursor-pointer gap-3 rounded-xl border p-3", template === key ? "border-primary bg-primary/5" : "border-border")}>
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
