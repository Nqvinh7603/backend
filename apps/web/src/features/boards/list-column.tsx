"use client";

import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowLeft, ChevronsLeftRight, MoreHorizontal, Plus, X } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { InlineText } from "./bits";
import type { BoardStrings } from "./strings";
import type { CardSummary, ListView } from "./types";
import { LIMITS } from "./types";

export type ListActions = {
  rename: (title: string) => void;
  addCard: (title: string, atTop: boolean) => Promise<boolean>;
  copy: (title: string) => void;
  moveAll: (toListId: number) => void;
  archiveAll: () => void;
  archive: () => void;
  sort: (by: "due" | "created" | "name") => void;
  toggleCollapsed: () => void;
};

type Props = {
  list: ListView;
  cards: CardSummary[];
  totalOpen: number;
  otherLists: ListView[];
  collapsed: boolean;
  composer: "top" | "bottom" | null;
  setComposer: (where: "top" | "bottom" | null) => void;
  onHover: (listId: number | null) => void;
  actions: ListActions;
  renderCard: (card: CardSummary) => ReactNode;
  t: BoardStrings;
};

// Một cột danh sách: kéo bằng phần đầu, đổi tên tại chỗ, menu thao tác như Trello, ô thêm thẻ ở đầu hoặc cuối.
export function ListColumn({ list, cards, totalOpen, otherLists, collapsed, composer, setComposer, onHover, actions, renderCard, t }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: `list-${list.id}`, data: { type: "list", listId: list.id } });
  const style: CSSProperties = { transform: CSS.Translate.toString(transform), transition };

  if (collapsed)
    return (
      <li ref={setNodeRef} style={style} className="shrink-0 snap-start self-start" onMouseEnter={() => onHover(list.id)}>
        <button type="button" className="flex w-11 flex-col items-center gap-3 rounded-[12px] bg-[color-mix(in_oklch,var(--foreground)_5%,var(--background))] py-3 text-foreground transition-colors hover:bg-item-hover" onClick={actions.toggleCollapsed} aria-label={`${t.expand}: ${list.title}`} {...attributes} {...listeners}>
          <ChevronsLeftRight className="size-4" aria-hidden="true" />
          <span className="text-ui font-semibold [writing-mode:vertical-rl]">{list.title}</span>
          <span className="text-meta text-muted-foreground tabular-nums">{totalOpen}</span>
        </button>
      </li>
    );

  return (
    <li ref={setNodeRef} style={style} className={cn("group/list flex max-h-full w-[85vw] shrink-0 snap-center flex-col self-start rounded-[12px] bg-[color-mix(in_oklch,var(--foreground)_5%,var(--background))] text-foreground sm:w-[272px] sm:snap-start", isDragging && "opacity-50")} onMouseEnter={() => onHover(list.id)} onMouseLeave={() => onHover(null)} aria-label={list.title}>
      <div className="flex items-center gap-1 px-2 pt-2 pb-1.5" {...attributes} {...listeners}>
        <h3 className="min-w-0 flex-1 text-ui font-semibold">
          <InlineText value={list.title} max={LIMITS.title} label={t.rename} onSave={actions.rename} className="w-full rounded-[6px] px-1.5 py-1" inputClassName="rounded-[6px] text-ui font-semibold" />
        </h3>
        <span className="px-1 text-meta text-muted-foreground tabular-nums" aria-label={t.cardCount(totalOpen)}>
          {totalOpen}
        </span>
        <ListMenu list={list} otherLists={otherLists} actions={actions} onAddTop={() => setComposer("top")} t={t} />
      </div>
      <SortableContext items={cards.map((card) => `card-${card.id}`)} strategy={verticalListSortingStrategy}>
        <ol className="flex min-h-2 flex-col gap-2 overflow-y-auto px-2 pb-1">
          {composer === "top" && (
            <li>
              <Composer onAdd={(title) => actions.addCard(title, true)} onClose={() => setComposer(null)} t={t} />
            </li>
          )}
          {cards.map(renderCard)}
        </ol>
      </SortableContext>
      <div className="px-2 pb-2">
        {composer === "bottom" ? (
          <Composer onAdd={(title) => actions.addCard(title, false)} onClose={() => setComposer(null)} t={t} />
        ) : (
          <button type="button" className="flex h-8 w-full items-center gap-2 rounded-[8px] px-2 text-board text-muted-foreground transition-colors hover:bg-foreground/6 hover:text-foreground" onClick={() => setComposer("bottom")}>
            <Plus className="size-4" aria-hidden="true" />
            {t.addCard}
          </button>
        )}
      </div>
    </li>
  );
}

// Ô thêm thẻ: Enter thêm và giữ ô mở cho thẻ tiếp theo; Esc hoặc ✕ để đóng.
function Composer({ onAdd, onClose, t }: { onAdd: (title: string) => Promise<boolean>; onClose: () => void; t: BoardStrings }) {
  const [title, setTitle] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => ref.current?.focus(), []);
  const submit = async () => {
    const value = title.trim();
    if (!value) return;
    setTitle("");
    const ok = await onAdd(value);
    if (!ok) setTitle(value);
    ref.current?.focus();
  };
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <textarea
        ref={ref}
        value={title}
        maxLength={LIMITS.cardTitle}
        rows={2}
        aria-label={t.cardTitlePlaceholder}
        placeholder={t.cardTitlePlaceholder}
        className="w-full resize-none rounded-[8px] border border-border bg-card px-2.5 py-2 text-board text-foreground shadow-[0_1px_1px_rgb(15_23_42/0.06)] outline-none focus:border-ring"
        onChange={(event) => setTitle(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            void submit();
          } else if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            onClose();
          }
        }}
      />
      <div className="flex items-center gap-1">
        <Button type="submit" size="sm">
          {t.addCard}
        </Button>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={t.close} onClick={onClose}>
          <X />
        </Button>
      </div>
    </form>
  );
}

// Thêm danh sách ở cuối bảng.
export function AddListColumn({ onAdd, t, disabled }: { onAdd: (title: string) => Promise<boolean>; t: BoardStrings; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  if (!open)
    return (
      <li className="w-[85vw] shrink-0 snap-center self-start sm:w-[272px] sm:snap-start">
        <button type="button" disabled={disabled} className="flex h-11 w-full items-center gap-2 rounded-[12px] bg-foreground/5 px-3 text-ui font-medium text-muted-foreground transition-colors hover:bg-foreground/8 hover:text-foreground disabled:opacity-50" onClick={() => setOpen(true)}>
          <Plus className="size-4" aria-hidden="true" />
          {t.addAnotherList}
        </button>
      </li>
    );
  return (
    <li className="w-[85vw] shrink-0 snap-center self-start rounded-[12px] bg-[color-mix(in_oklch,var(--foreground)_5%,var(--background))] p-2 sm:w-[272px] sm:snap-start">
      <form
        className="grid gap-2"
        onSubmit={async (event) => {
          event.preventDefault();
          const value = title.trim();
          if (!value) return;
          if (await onAdd(value)) setTitle("");
        }}
      >
        <Input autoFocus value={title} maxLength={LIMITS.title} placeholder={t.listTitle} aria-label={t.listTitle} onChange={(event) => setTitle(event.target.value)} onKeyDown={(event) => event.key === "Escape" && setOpen(false)} />
        <div className="flex items-center gap-1">
          <Button type="submit" size="sm">
            {t.addList}
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={t.close} onClick={() => setOpen(false)}>
            <X />
          </Button>
        </div>
      </form>
    </li>
  );
}

type MenuView = "main" | "copy" | "moveAll" | "sort";

function ListMenu({ list, otherLists, actions, onAddTop, t }: { list: ListView; otherLists: ListView[]; actions: ListActions; onAddTop: () => void; t: BoardStrings }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<MenuView>("main");
  const [title, setTitle] = useState(list.title);
  const close = () => setOpen(false);
  const item = "flex w-full items-center px-3 py-2 text-left text-ui hover:bg-item-hover";
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setView("main");
          setTitle(list.title);
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="icon-xs" className="rounded-[6px] text-muted-foreground opacity-0 transition-opacity group-hover/list:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100 max-lg:opacity-100" aria-label={`${t.listActions}: ${list.title}`} onPointerDown={(event) => event.stopPropagation()}>
          <MoreHorizontal />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="start">
        <div className="flex items-center border-b border-border px-2 py-2">
          {view !== "main" && (
            <Button type="button" variant="ghost" size="icon-xs" aria-label={t.cancel} onClick={() => setView("main")}>
              <ArrowLeft />
            </Button>
          )}
          <p className="flex-1 text-center text-label text-muted-foreground">{view === "copy" ? t.copyList : view === "moveAll" ? t.moveAllCards : view === "sort" ? t.sortBy : t.listActions}</p>
        </div>
        {view === "main" && (
          <div className="grid py-1">
            <button type="button" className={item} onClick={() => { close(); onAddTop(); }}>{t.addCardTop}</button>
            <button type="button" className={item} onClick={() => setView("copy")}>{t.copyList}</button>
            <button type="button" className={item} disabled={!otherLists.length} onClick={() => setView("moveAll")}>{t.moveAllCards}</button>
            <button type="button" className={item} onClick={() => setView("sort")}>{t.sortBy}…</button>
            <button type="button" className={item} onClick={() => { close(); actions.toggleCollapsed(); }}>{t.collapse}</button>
            <div className="my-1 border-t border-border" />
            <button type="button" className={item} onClick={() => { close(); actions.archiveAll(); }}>{t.archiveAllCards}</button>
            <button type="button" className={item} onClick={() => { close(); actions.archive(); }}>{t.archiveList}</button>
          </div>
        )}
        {view === "copy" && (
          <form className="grid gap-2 p-3" onSubmit={(event) => { event.preventDefault(); if (title.trim()) { close(); actions.copy(title.trim()); } }}>
            <Input autoFocus value={title} maxLength={LIMITS.title} aria-label={t.listTitle} onChange={(event) => setTitle(event.target.value)} />
            <Button type="submit" size="sm">{t.copyList}</Button>
          </form>
        )}
        {view === "moveAll" && (
          <div className="grid py-1">
            {otherLists.map((other) => (
              <button key={other.id} type="button" className={item} onClick={() => { close(); actions.moveAll(other.id); }}>
                {other.title}
              </button>
            ))}
          </div>
        )}
        {view === "sort" && (
          <div className="grid py-1">
            {(["due", "created", "name"] as const).map((by) => (
              <button key={by} type="button" className={item} onClick={() => { close(); actions.sort(by); }}>
                {t.sorts[by]}
              </button>
            ))}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
