"use client";

import { Archive, ArrowDown, ArrowRight, ArrowUp, CheckSquare, Clock, Copy, CreditCard, List, MessageSquare, PaintBucket, RotateCcw, Tag, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { CommentMarkdown } from "@/features/comments/markdown";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { boardsApi } from "./api";
import { failToast, InlineConfirm, InlineText, LabelChip } from "./bits";
import { shortDate } from "./card-front";
import { coverStyle } from "./colors";
import { DESCRIPTION_PROSE, entersEditOnClick } from "./description";
import { dueState } from "./filter";
import { CoverPicker, DatesEditor, DestinationPicker, LabelPicker, type Destination } from "./pickers";
import type { BoardStrings } from "./strings";
import type { CardDetail, CardPatch, Checklist, Label, ListView } from "./types";
import { LIMITS } from "./types";

export type CardDialogProps = {
  boardId: number;
  cardId: number | null;
  lists: ListView[];
  labels: Label[];
  countIn: (listId: number) => number;
  indexOf: (cardId: number) => number;
  today: string;
  locale: Locale;
  t: BoardStrings;
  onClose: () => void;
  onChanged: (detail: CardDetail) => void;
  onLabel: (label: Label) => void;
  onLabelRemoved: (labelId: number) => void;
  onArchive: (cardId: number) => void;
  onDelete: (cardId: number) => void;
  onMove: (cardId: number, destination: Destination) => Promise<CardDetail | null>;
  onCopied: (detail: CardDetail) => void;
};

// Hộp thoại thẻ như Trello: tiêu đề, "trong danh sách X", nhãn, ngày, mô tả Markdown, nhiều checklist, bìa, ghi chú + hoạt động
// trong một dòng thời gian, và các thao tác chuyển / sao chép / lưu trữ / xoá. Mọi lệnh ghi trả về thẻ đầy đủ, nên hộp thoại
// và mặt trước của thẻ trên bảng luôn khớp nhau.
export function CardDialog(props: CardDialogProps) {
  const { cardId, onClose, t } = props;
  return (
    <Dialog open={cardId !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        // Radix bắt Esc ở pha capture, trước onKeyDown của ô nhập: Esc trong ô đang sửa chỉ huỷ ô đó, không đóng cả thẻ.
        // Ngoại lệ: ô ghi chú còn trống (data-esc-closes) thì Esc đóng thẻ như thường.
        onEscapeKeyDown={(event) => {
          const field = event.target instanceof Element ? event.target.closest("textarea, input") : null;
          if (field && !field.hasAttribute("data-esc-closes")) event.preventDefault();
        }}
        className="top-0 left-0 h-dvh max-h-dvh w-full max-w-none translate-x-0 translate-y-0 gap-0 overflow-y-auto p-0 sm:top-1/2 sm:left-1/2 sm:h-auto sm:max-h-[92dvh] sm:max-w-3xl sm:-translate-x-1/2 sm:-translate-y-1/2" aria-describedby={undefined}>
        {cardId !== null && <CardBody key={cardId} {...props} cardId={cardId} />}
        <Button type="button" variant="ghost" size="icon-sm" className="absolute top-2 right-2 bg-card/80" aria-label={t.close} onClick={onClose}>
          <X />
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function CardBody({ boardId, cardId, lists, labels, countIn, indexOf, today, locale, t, onChanged, onLabel, onLabelRemoved, onArchive, onDelete, onMove, onCopied, onClose }: CardDialogProps & { cardId: number }) {
  const [detail, setDetail] = useState<CardDetail | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let alive = true;
    boardsApi
      .getCard(boardId, cardId)
      .then((card) => alive && setDetail(card))
      .catch(() => alive && setMissing(true));
    return () => {
      alive = false;
    };
  }, [boardId, cardId]);

  const apply = useCallback(
    async (request: Promise<CardDetail>) => {
      try {
        const next = await request;
        setDetail(next);
        onChanged(next);
        return next;
      } catch (error) {
        failToast(error, t);
        return null;
      }
    },
    [onChanged, t],
  );

  if (missing) return <p className="p-6 text-ui text-muted-foreground">{t.errors.notFound}</p>;
  if (!detail)
    return (
      <div className="grid gap-3 p-6" aria-busy="true">
        <DialogTitle className="sr-only">{t.loading}</DialogTitle>
        <Skeleton className="h-7 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-24 w-full" />
      </div>
    );

  const patch = (body: CardPatch) => apply(boardsApi.updateCard(boardId, detail.id, body));
  const cardLabels = detail.labelIds.map((id) => labels.find((label) => label.id === id)).filter((label): label is Label => !!label);
  const toggleLabel = (labelId: number) => patch({ labelIds: detail.labelIds.includes(labelId) ? detail.labelIds.filter((id) => id !== labelId) : [...detail.labelIds, labelId] });
  const state = dueState(detail, today);

  return (
    <div>
      {detail.cover && <div className="h-16" style={coverStyle(detail.cover)} aria-hidden="true" />}
      {detail.archived && (
        <p className="flex items-center gap-2 bg-warning-bg px-6 py-3 text-ui text-foreground">
          <Archive className="size-4" aria-hidden="true" />
          {t.archivedBanner}
        </p>
      )}
      <div className="grid gap-6 p-4 sm:grid-cols-[minmax(0,1fr)_11rem] sm:p-6">
        <div className="grid min-w-0 content-start gap-6">
          <header className="flex gap-3 pr-8">
            <CreditCard className="mt-1.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <DialogTitle asChild>
                <h2 className="text-subhead text-foreground">
                  <InlineText value={detail.title} max={LIMITS.cardTitle} label={t.rename} multiline onSave={(title) => patch({ title })} className="w-full px-1 -mx-1" inputClassName="text-subhead" />
                </h2>
              </DialogTitle>
              <DialogDescription className="mt-1 text-meta text-muted-foreground">{t.inListOf(detail.listTitle)}</DialogDescription>
            </div>
          </header>

          {(cardLabels.length > 0 || detail.dueDate || detail.startDate) && (
            <div className="flex flex-wrap gap-6 pl-8">
              {cardLabels.length > 0 && (
                <div className="grid gap-1.5">
                  <p className="text-label text-muted-foreground">{t.labels}</p>
                  <div className="flex flex-wrap gap-1">
                    {cardLabels.map((label) => (
                      <LabelChip key={label.id} name={label.name || " "} color={label.color} expanded className="h-7 px-3 text-meta" />
                    ))}
                    <SidePopover icon={<Tag />} label={t.labels} compact>
                      <LabelPicker boardId={boardId} labels={labels} selected={detail.labelIds} onToggle={toggleLabel} onLabel={onLabel} onLabelRemoved={onLabelRemoved} t={t} />
                    </SidePopover>
                  </div>
                </div>
              )}
              {(detail.dueDate || detail.startDate) && (
                <div className="grid gap-1.5">
                  <p className="text-label text-muted-foreground">{t.dates}</p>
                  <div className="flex items-center gap-2">
                    <Checkbox checked={detail.done} aria-label={t.markDone} onCheckedChange={(checked) => patch({ done: checked === true })} />
                    <span className="inline-flex h-7 items-center gap-2 rounded-full bg-secondary px-3 text-meta">
                      {detail.startDate ? `${shortDate(detail.startDate, locale)} – ` : ""}
                      {detail.dueDate ? shortDate(detail.dueDate, locale) : ""}
                      {state === "overdue" && <span className="rounded-full bg-destructive/12 px-1.5 text-tag text-destructive">{t.overdueBadge}</span>}
                      {state === "soon" && <span className="rounded-full bg-warning-bg px-1.5 text-tag text-warning">{t.soonBadge}</span>}
                      {state === "done" && <span className="rounded-full bg-success-bg px-1.5 text-tag text-success">{t.doneBadge}</span>}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          <Description value={detail.description} onSave={(description) => patch({ description })} t={t} />

          {detail.checklists.map((checklist) => (
            <ChecklistBlock key={checklist.id} checklist={checklist} boardId={boardId} cardId={detail.id} apply={apply} t={t} />
          ))}

          <Feed detail={detail} boardId={boardId} apply={apply} locale={locale} t={t} />
        </div>

        <aside className="grid content-start gap-4">
          <div className="grid gap-1.5">
            <p className="text-label text-muted-foreground">{t.addToCard}</p>
            <SidePopover icon={<Tag />} label={t.labels}>
              <LabelPicker boardId={boardId} labels={labels} selected={detail.labelIds} onToggle={toggleLabel} onLabel={onLabel} onLabelRemoved={onLabelRemoved} t={t} />
            </SidePopover>
            <SidePopover icon={<CheckSquare />} label={t.checklist}>
              {(close) => <NewChecklist onAdd={async (title) => { if (await apply(boardsApi.addChecklist(boardId, detail.id, title))) close(); }} t={t} />}
            </SidePopover>
            <SidePopover icon={<Clock />} label={t.dates}>
              {(close) => (
                <DatesEditor
                  start={detail.startDate}
                  due={detail.dueDate}
                  done={detail.done}
                  t={t}
                  onSave={async (body) => {
                    if (await patch(body)) close();
                  }}
                />
              )}
            </SidePopover>
            <SidePopover icon={<PaintBucket />} label={t.cover}>
              <CoverPicker value={detail.cover} onChange={(cover) => patch({ cover })} t={t} />
            </SidePopover>
          </div>
          <div className="grid gap-1.5">
            <p className="text-label text-muted-foreground">{t.actions}</p>
            <SidePopover icon={<ArrowRight />} label={t.moveTo}>
              {(close) => (
                <MoveForm
                  boardId={boardId}
                  lists={lists}
                  countIn={countIn}
                  initial={{ boardId, listId: detail.listId, index: Math.max(0, indexOf(detail.id)) }}
                  submitLabel={t.move}
                  t={t}
                  onSubmit={async (destination) => {
                    const moved = await onMove(detail.id, destination);
                    if (moved) {
                      close();
                      if (moved.boardId !== boardId) onClose();
                      else setDetail(moved);
                    }
                  }}
                />
              )}
            </SidePopover>
            <SidePopover icon={<Copy />} label={t.copy}>
              {(close) => <CopyForm detail={detail} boardId={boardId} lists={lists} countIn={countIn} t={t} onCopied={(copy) => { close(); onCopied(copy); }} />}
            </SidePopover>
            {detail.archived ? (
              <>
                <SideButton icon={<RotateCcw />} label={t.restore} onClick={() => patch({ archived: false })} />
                <InlineConfirm label={<><Trash2 className="size-4" /> {t.delete}</>} question={t.deleteCardConfirm} confirmLabel={t.confirmDelete} cancelLabel={t.cancel} className="w-full justify-start" onConfirm={() => { onClose(); onDelete(detail.id); }} />
              </>
            ) : (
              <SideButton
                icon={<Archive />}
                label={t.archive}
                onClick={() => {
                  onArchive(detail.id);
                  setDetail({ ...detail, archived: true });
                }}
              />
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

function SideButton({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <Button type="button" variant="secondary" size="sm" className="w-full justify-start" onClick={onClick}>
      {icon}
      {label}
    </Button>
  );
}

// Nút ở cột phải mở một bảng nhỏ (Popover) có tiêu đề, như các "pop-over" của Trello.
function SidePopover({ icon, label, children, compact = false }: { icon: ReactNode; label: string; children: ReactNode | ((close: () => void) => ReactNode); compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {compact ? (
          <Button type="button" variant="secondary" size="icon-sm" className="size-7 rounded-full" aria-label={label}>
            +
          </Button>
        ) : (
          <Button type="button" variant="secondary" size="sm" className="w-full justify-start">
            {icon}
            {label}
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80" onEscapeKeyDown={(event) => event.stopPropagation()}>
        <p className="mb-3 text-center text-label text-muted-foreground">{label}</p>
        {typeof children === "function" ? children(close) : children}
      </PopoverContent>
    </Popover>
  );
}

function NewChecklist({ onAdd, t }: { onAdd: (title: string) => void; t: BoardStrings }) {
  const [title, setTitle] = useState(t.checklist);
  return (
    <form className="grid gap-2" onSubmit={(event) => { event.preventDefault(); if (title.trim()) onAdd(title.trim()); }}>
      <label className="grid gap-1 text-label text-muted-foreground">
        {t.checklistTitle}
        <Input autoFocus value={title} maxLength={LIMITS.title} onChange={(event) => setTitle(event.target.value)} onFocus={(event) => event.target.select()} />
      </label>
      <Button type="submit" size="sm">
        {t.addChecklist}
      </Button>
    </form>
  );
}

function MoveForm({ boardId, lists, countIn, initial, submitLabel, onSubmit, t }: { boardId: number; lists: ListView[]; countIn: (listId: number) => number; initial: Destination; submitLabel: string; onSubmit: (destination: Destination) => void; t: BoardStrings }) {
  const [destination, setDestination] = useState<Destination>(initial);
  return (
    <div className="grid gap-3">
      <DestinationPicker currentBoardId={boardId} currentLists={lists} countIn={countIn} initial={initial} value={destination} onChange={setDestination} t={t} />
      <Button type="button" size="sm" disabled={!destination.listId} onClick={() => onSubmit(destination)}>
        {submitLabel}
      </Button>
    </div>
  );
}

function CopyForm({ detail, boardId, lists, countIn, onCopied, t }: { detail: CardDetail; boardId: number; lists: ListView[]; countIn: (listId: number) => number; onCopied: (copy: CardDetail) => void; t: BoardStrings }) {
  const [title, setTitle] = useState(detail.title);
  const [keep, setKeep] = useState({ keepLabels: true, keepChecklists: true, keepComments: false });
  const initial: Destination = { boardId, listId: detail.listId, index: countIn(detail.listId) };
  const [destination, setDestination] = useState<Destination>(initial);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      const copy = await boardsApi.copyCard(boardId, detail.id, { boardId: destination.boardId, listId: destination.listId, index: destination.index, title: title.trim(), ...keep });
      onCopied(copy);
    } catch (error) {
      failToast(error, t);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid gap-3">
      <label className="grid gap-1 text-label text-muted-foreground">
        {t.checklistTitle}
        <textarea value={title} maxLength={LIMITS.cardTitle} rows={2} onChange={(event) => setTitle(event.target.value)} className="w-full resize-none border border-input bg-background px-2 py-1 text-ui text-foreground" aria-label={t.copyCard} />
      </label>
      <fieldset className="grid gap-1">
        <legend className="mb-1 text-label text-muted-foreground">{t.keep}</legend>
        {(["keepLabels", "keepChecklists", "keepComments"] as const).map((key) => (
          <label key={key} className="flex items-center gap-2 text-ui">
            <Checkbox checked={keep[key]} onCheckedChange={(checked) => setKeep({ ...keep, [key]: checked === true })} />
            {t[key]}
          </label>
        ))}
      </fieldset>
      <DestinationPicker currentBoardId={boardId} currentLists={lists} countIn={(listId) => countIn(listId) + (listId === detail.listId ? 1 : 0)} initial={initial} value={destination} onChange={setDestination} t={t} />
      <Button type="button" size="sm" disabled={busy || !title.trim() || !destination.listId} onClick={submit}>
        {t.copyCard}
      </Button>
    </div>
  );
}

// Mô tả: Markdown hiển thị (tập con an toàn của phần bình luận), bấm để sửa; tab Viết / Xem trước. Esc huỷ sửa, không đóng thẻ.
function Description({ value, onSave, t }: { value: string; onSave: (value: string) => Promise<unknown>; t: BoardStrings }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (editing && tab === "write") ref.current?.focus();
  }, [editing, tab]);
  const cancel = () => {
    setDraft(value);
    setEditing(false);
  };
  return (
    <section className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
      <div className="flex items-center gap-3">
        <List className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <h3 className="min-w-0 flex-1 text-item text-foreground">{t.description}</h3>
        {!editing && value && (
          <Button type="button" variant="secondary" size="sm" onClick={() => { setDraft(value); setEditing(true); }}>
            {t.edit}
          </Button>
        )}
      </div>
      <div className="min-w-0 pl-8">
        {!editing ? (
          value ? (
            // Không bọc trong <button>: link, khối code và bảng bên trong phải bấm, bôi đen, cuộn được. Bấm chữ thường vẫn vào sửa
            // (tiện cho chuột); bàn phím và trình đọc màn hình dùng nút "Sửa" ở trên.
            <div
              className="min-w-0"
              onClick={(event) => {
                if (!entersEditOnClick(event.target instanceof Element ? event.target : null, window.getSelection()?.toString() ?? "")) return;
                setDraft(value);
                setEditing(true);
              }}
            >
              <CommentMarkdown rich source={value} className={DESCRIPTION_PROSE} />
            </div>
          ) : (
            <button type="button" className="block min-h-14 w-full bg-secondary px-3 py-2 text-left text-desc text-muted-foreground hover:bg-item-hover" onClick={() => { setDraft(""); setEditing(true); }}>
              {t.descriptionPlaceholder}
            </button>
          )
        ) : (
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
            <div role="tablist" className="flex gap-1 text-ui">
              {(["write", "preview"] as const).map((key) => (
                <button key={key} type="button" role="tab" aria-selected={tab === key} className={cn("px-3 py-1", tab === key ? "bg-secondary font-semibold text-foreground" : "text-muted-foreground hover:text-foreground")} onClick={() => setTab(key)}>
                  {key === "write" ? t.write : t.preview}
                </button>
              ))}
            </div>
            {tab === "write" ? (
              <textarea
                ref={ref}
                value={draft}
                maxLength={LIMITS.description}
                rows={8}
                aria-label={t.description}
                placeholder={t.descriptionPlaceholder}
                className="w-full resize-y border border-ring bg-background px-3 py-2 font-mono text-desc text-foreground outline-none"
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    event.preventDefault();
                    event.stopPropagation();
                    cancel();
                  } else if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                    event.preventDefault();
                    void onSave(draft).then((ok) => ok && setEditing(false));
                  }
                }}
              />
            ) : (
              <div className="min-h-24 min-w-0 border border-border px-3 py-2">
                <CommentMarkdown rich source={draft} className={DESCRIPTION_PROSE} />
              </div>
            )}
            <div className="flex items-center gap-2">
              <Button type="button" size="sm" onClick={() => void onSave(draft).then((ok) => ok && setEditing(false))}>
                {t.save}
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={cancel}>
                {t.cancel}
              </Button>
              <span className="ml-auto text-meta text-muted-foreground tabular-nums">
                {draft.length}/{LIMITS.description}
              </span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function ChecklistBlock({ checklist, boardId, cardId, apply, t }: { checklist: Checklist; boardId: number; cardId: number; apply: (request: Promise<CardDetail>) => Promise<CardDetail | null>; t: BoardStrings }) {
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const done = checklist.items.filter((item) => item.done).length;
  const total = checklist.items.length;
  const percent = total ? Math.round((done / total) * 100) : 0;
  const visible = checklist.hideDone ? checklist.items.filter((item) => !item.done) : checklist.items;
  const addItem = async () => {
    const value = text.trim();
    if (!value) return;
    setText("");
    if (!(await apply(boardsApi.addItem(boardId, cardId, checklist.id, value)))) setText(value);
  };
  return (
    <section className="grid gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <CheckSquare className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <h3 className="min-w-0 flex-1 text-item text-foreground">
          <InlineText value={checklist.title} max={LIMITS.title} label={t.rename} onSave={(title) => apply(boardsApi.updateChecklist(boardId, cardId, checklist.id, { title }))} className="w-full" />
        </h3>
        {done > 0 && (
          <Button type="button" variant="secondary" size="sm" onClick={() => apply(boardsApi.updateChecklist(boardId, cardId, checklist.id, { hideDone: !checklist.hideDone }))}>
            {checklist.hideDone ? t.showChecked(done) : t.hideChecked}
          </Button>
        )}
        <InlineConfirm label={t.delete} question={t.deleteChecklist + "?"} confirmLabel={t.confirmDelete} cancelLabel={t.cancel} onConfirm={() => apply(boardsApi.deleteChecklist(boardId, cardId, checklist.id))} />
      </div>
      <div className="flex items-center gap-3 pl-0.5">
        <span className="w-7 text-meta text-muted-foreground tabular-nums">{percent}%</span>
        <div className="h-2 flex-1 bg-secondary" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={checklist.title}>
          <div className={cn("h-full transition-[width]", percent === 100 ? "bg-success" : "bg-primary")} style={{ width: `${percent}%` }} />
        </div>
      </div>
      <ul className="grid gap-0.5 pl-0.5">
        {visible.map((item) => {
          const index = checklist.items.findIndex((other) => other.id === item.id);
          return (
            <li key={item.id} className="group/item flex items-start gap-3 py-1 hover:bg-item-hover">
              <Checkbox className="mt-1 ml-1" checked={item.done} aria-label={item.text} onCheckedChange={(checked) => apply(boardsApi.updateItem(boardId, cardId, item.id, { done: checked === true }))} />
              <InlineText value={item.text} max={LIMITS.item} label={t.rename} multiline onSave={(value) => apply(boardsApi.updateItem(boardId, cardId, item.id, { text: value }))} className={cn("flex-1 text-desc", item.done && "text-muted-foreground line-through")} />
              <span className="flex shrink-0 opacity-0 group-hover/item:opacity-100 focus-within:opacity-100 max-lg:opacity-100">
                <Button type="button" variant="ghost" size="icon-xs" aria-label={t.moveUp} disabled={index === 0} onClick={() => apply(boardsApi.moveItem(boardId, cardId, item.id, index - 1))}>
                  <ArrowUp />
                </Button>
                <Button type="button" variant="ghost" size="icon-xs" aria-label={t.moveDown} disabled={index === total - 1} onClick={() => apply(boardsApi.moveItem(boardId, cardId, item.id, index + 1))}>
                  <ArrowDown />
                </Button>
                <Button type="button" variant="ghost" size="icon-xs" aria-label={t.delete} onClick={() => apply(boardsApi.deleteItem(boardId, cardId, item.id))}>
                  <Trash2 />
                </Button>
              </span>
            </li>
          );
        })}
      </ul>
      <div className="pl-8">
        {adding ? (
          <form className="grid gap-2" onSubmit={(event) => { event.preventDefault(); void addItem(); }}>
            <textarea
              autoFocus
              value={text}
              rows={2}
              maxLength={LIMITS.item}
              aria-label={t.itemPlaceholder}
              placeholder={t.itemPlaceholder}
              className="w-full resize-none border border-ring bg-background px-3 py-2 text-desc text-foreground outline-none"
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void addItem();
                } else if (event.key === "Escape") {
                  event.preventDefault();
                  event.stopPropagation();
                  setAdding(false);
                }
              }}
            />
            <div className="flex gap-2">
              <Button type="submit" size="sm">{t.addItem}</Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setAdding(false)}>{t.cancel}</Button>
            </div>
          </form>
        ) : (
          <Button type="button" variant="secondary" size="sm" onClick={() => setAdding(true)}>
            {t.addItem}
          </Button>
        )}
      </div>
    </section>
  );
}

// Ghi chú và hoạt động chung một dòng thời gian, mới nhất ở trên.
function Feed({ detail, boardId, apply, locale, t }: { detail: CardDetail; boardId: number; apply: (request: Promise<CardDetail>) => Promise<CardDetail | null>; locale: Locale; t: BoardStrings }) {
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const when = (iso: string) => new Intl.DateTimeFormat(intlLocale(locale), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  const entries = [
    ...detail.comments.map((comment) => ({ kind: "comment" as const, at: comment.createdAt, comment })),
    ...detail.activity.map((activity) => ({ kind: "activity" as const, at: activity.createdAt, activity })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const add = async () => {
    const body = draft.trim();
    if (!body) return;
    if (await apply(boardsApi.addComment(boardId, detail.id, body))) setDraft("");
  };
  return (
    <section className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
      <div className="flex items-center gap-3">
        <MessageSquare className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <h3 className="text-item text-foreground">{t.activity}</h3>
      </div>
      <form className="grid gap-2 pl-8" onSubmit={(event) => { event.preventDefault(); void add(); }}>
        <textarea
          value={draft}
          rows={draft ? 3 : 1}
          maxLength={LIMITS.comment}
          aria-label={t.commentPlaceholder}
          placeholder={t.commentPlaceholder}
          data-esc-closes={draft ? undefined : ""}
          className="w-full resize-y border border-border bg-background px-3 py-2 text-desc text-foreground outline-none focus:border-ring"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              void add();
            } else if (event.key === "Escape" && draft) {
              event.stopPropagation();
              setDraft("");
            }
          }}
        />
        {draft && (
          <div>
            <Button type="submit" size="sm">{t.save}</Button>
          </div>
        )}
      </form>
      <ol className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 pl-8">
        {entries.map((entry) =>
          entry.kind === "activity" ? (
            <li key={`a${entry.activity.id}`} className="text-desc text-muted-foreground">
              <span className="font-semibold text-foreground">{t.you}</span> {t.feed[entry.activity.kind]?.(entry.activity.payload) ?? entry.activity.kind}
              <span className="block text-meta">{when(entry.at)}</span>
            </li>
          ) : (
            <li key={`c${entry.comment.id}`} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1">
              <p className="flex flex-wrap gap-x-3 text-meta text-muted-foreground">
                <span className="font-semibold text-foreground">{t.you}</span>
                <span>{when(entry.at)}</span>
                {entry.comment.updatedAt !== entry.comment.createdAt && <span>{t.edited}</span>}
              </p>
              {editing === entry.comment.id ? (
                <form className="grid gap-2" onSubmit={async (event) => { event.preventDefault(); if (editDraft.trim() && (await apply(boardsApi.updateComment(boardId, detail.id, entry.comment.id, editDraft.trim())))) setEditing(null); }}>
                  <textarea autoFocus value={editDraft} rows={3} maxLength={LIMITS.comment} aria-label={t.edit} className="w-full resize-y border border-ring bg-background px-3 py-2 text-desc text-foreground outline-none" onChange={(event) => setEditDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); setEditing(null); } }} />
                  <div className="flex gap-2">
                    <Button type="submit" size="sm">{t.save}</Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(null)}>{t.cancel}</Button>
                  </div>
                </form>
              ) : (
                <div className="border border-border bg-card px-3 py-2">
                  <CommentMarkdown source={entry.comment.body} className={DESCRIPTION_PROSE} />
                </div>
              )}
              {editing !== entry.comment.id && (
                <div className="flex items-start gap-3 text-meta">
                  <button type="button" className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline" onClick={() => { setEditing(entry.comment.id); setEditDraft(entry.comment.body); }}>
                    {t.edit}
                  </button>
                  <InlineConfirm size="xs" label={t.delete} question={t.delete + "?"} confirmLabel={t.confirmDelete} cancelLabel={t.cancel} onConfirm={() => apply(boardsApi.deleteComment(boardId, detail.id, entry.comment.id))} />
                </div>
              )}
            </li>
          ),
        )}
      </ol>
    </section>
  );
}
