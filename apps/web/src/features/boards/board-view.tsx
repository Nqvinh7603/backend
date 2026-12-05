"use client";

import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { horizontalListSortingStrategy, SortableContext, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { Filter, Keyboard, MoreHorizontal, Search, Star } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { boardsApi } from "./api";
import { failToast, InlineText, LabelChip } from "./bits";
import { BoardMenu } from "./board-menu";
import { CardDialog } from "./card-dialog";
import { CardFace, SortableCard } from "./card-front";
import { boardTint, tileStyle } from "./colors";
import { activeFilterCount, EMPTY_FILTER, matchesFilter, todayIso, type CardFilter, type DueFilter } from "./filter";
import { ImportDialog } from "./import-dialog";
import { AddListColumn, ListColumn } from "./list-column";
import type { Destination } from "./pickers";
import { QuickEdit, type QuickPanel } from "./quick-edit";
import { SearchDialog } from "./search-dialog";
import { boardReducer, fromDetail, openCards, openIndexOf, openLists, summaryOf, type BoardAction, type BoardState } from "./state";
import { boardStrings, type BoardStrings } from "./strings";
import type { CardDetail, CardSummary } from "./types";
import { LIMITS } from "./types";

// Kéo không bắt đầu từ ô đang gõ; phím Space/Enter chỉ nhấc thẻ khi chính thẻ (không phải nút bên trong) đang được chọn.
const isTyping = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
const mouseStart = MouseSensor.activators[0].handler;
const touchStart = TouchSensor.activators[0].handler;
const keyboardStart = KeyboardSensor.activators[0].handler;
class BoardMouseSensor extends MouseSensor {
  static activators: typeof MouseSensor.activators = [{ eventName: "onMouseDown", handler: (event, options) => !isTyping(event.nativeEvent.target) && mouseStart(event, options) }];
}
class BoardTouchSensor extends TouchSensor {
  static activators: typeof TouchSensor.activators = [{ eventName: "onTouchStart", handler: (event, options) => !isTyping(event.nativeEvent.target) && touchStart(event, options) }];
}
class BoardKeyboardSensor extends KeyboardSensor {
  static activators: typeof KeyboardSensor.activators = [{ eventName: "onKeyDown", handler: (event, options, context) => event.target === event.currentTarget && keyboardStart(event, options, context) }];
}

function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeStored(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Chế độ riêng tư: chỉ mất phần nhớ giao diện.
  }
}

type PendingDelete = { timer: ReturnType<typeof setTimeout>; run: () => void };

export function BoardView({ boardId, locale }: { boardId: number; locale: Locale }) {
  const t = boardStrings(locale);
  const router = useRouter();
  const params = useSearchParams();
  const [state, setState] = useState<BoardState | null>(null);
  const [missing, setMissing] = useState(false);
  const stateRef = useRef<BoardState | null>(null);
  useLayoutEffect(() => {
    stateRef.current = state;
  });
  const dispatch = useCallback((action: BoardAction) => setState((current) => (current ? boardReducer(current, action) : current)), []);
  const restore = useCallback((snapshot: BoardState) => setState(snapshot), []);

  // Thẻ đang mở ghi lên URL (?card=) để chép link được; link ?card= từ ô tìm kiếm (cùng trang) cũng mở đúng thẻ.
  const paramCard = Number(params.get("card")) || null;
  const [openCardId, setOpenCardId] = useState(paramCard);
  const [seenParam, setSeenParam] = useState(paramCard);
  if (paramCard !== seenParam) {
    setSeenParam(paramCard);
    setOpenCardId(paramCard);
  }
  const [quick, setQuick] = useState<{ cardId: number; panel: QuickPanel } | null>(null);
  const [filter, setFilter] = useState<CardFilter>(EMPTY_FILTER);
  const [filterOpen, setFilterOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [composer, setComposer] = useState<{ listId: number; where: "top" | "bottom" } | null>(null);
  const [labelsExpanded, setLabelsExpanded] = useState(() => readStored("sr_board_labels_expanded", false));
  const [collapsed, setCollapsed] = useState<number[]>(() => readStored(`sr_board_collapsed_${boardId}`, []));
  const [active, setActive] = useState<{ type: "card" | "list"; id: number } | null>(null);
  const dragSnapshot = useRef<BoardState | null>(null);
  const hoveredList = useRef<number | null>(null);
  const hoveredCard = useRef<number | null>(null);
  const pendingDeletes = useRef(new Map<number, PendingDelete>());
  const today = todayIso();

  const load = useCallback(() => {
    boardsApi
      .get(boardId)
      .then((detail) => setState(fromDetail(detail)))
      .catch(() => setMissing(true));
  }, [boardId]);
  useEffect(load, [load]);

  // Xoá thẻ chờ 5 giây để "Hoàn tác"; rời trang thì gửi ngay những lệnh còn chờ.
  useEffect(() => {
    const pending = pendingDeletes.current;
    return () => {
      for (const entry of pending.values()) {
        clearTimeout(entry.timer);
        entry.run();
      }
      pending.clear();
    };
  }, []);

  const openCard = useCallback((cardId: number | null) => {
    setOpenCardId(cardId);
    const url = new URL(window.location.href);
    if (cardId) url.searchParams.set("card", String(cardId));
    else url.searchParams.delete("card");
    window.history.replaceState(window.history.state, "", url);
  }, []);

  const labelsById = useMemo(() => new Map((state?.labels ?? []).map((label) => [label.id, label])), [state?.labels]);
  const sensors = useSensors(
    useSensor(BoardMouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(BoardTouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(BoardKeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // Cập nhật lạc quan: đổi giao diện trước, gọi API, lỗi thì trả về ảnh chụp trước đó và báo.
  const optimistic = useCallback(
    async <T,>(action: BoardAction | null, request: () => Promise<T>): Promise<T | null> => {
      const snapshot = stateRef.current;
      if (action) dispatch(action);
      try {
        return await request();
      } catch (error) {
        if (snapshot) restore(snapshot);
        failToast(error, t);
        return null;
      }
    },
    [dispatch, restore, t],
  );

  const onChanged = useCallback(
    (detail: CardDetail) => {
      if (detail.boardId === boardId) dispatch({ type: "card/upsert", card: summaryOf(detail) });
      else dispatch({ type: "card/remove", cardId: detail.id });
    },
    [boardId, dispatch],
  );

  const archiveCard = useCallback(
    async (cardId: number) => {
      const card = stateRef.current?.cards[cardId];
      if (!card || card.archived) return;
      const done = await optimistic({ type: "card/upsert", card: { ...card, archived: true } }, () => boardsApi.updateCard(boardId, cardId, { archived: true }));
      if (!done) return;
      toast(t.cardArchived, {
        action: {
          label: t.undo,
          onClick: () => void optimistic({ type: "card/upsert", card: { ...card, archived: false } }, () => boardsApi.updateCard(boardId, cardId, { archived: false })),
        },
      });
    },
    [boardId, optimistic, t],
  );

  const deleteCard = useCallback(
    (cardId: number) => {
      const snapshot = stateRef.current;
      const card = snapshot?.cards[cardId];
      if (!snapshot || !card) return;
      const index = (snapshot.order[card.listId] ?? []).indexOf(cardId);
      dispatch({ type: "card/remove", cardId });
      const run = () => {
        pendingDeletes.current.delete(cardId);
        boardsApi.deleteCard(boardId, cardId).catch((error) => {
          failToast(error, t);
          load();
        });
      };
      pendingDeletes.current.set(cardId, { timer: setTimeout(run, 5000), run });
      toast(t.cardDeleted, {
        duration: 5000,
        action: {
          label: t.undo,
          onClick: () => {
            const pending = pendingDeletes.current.get(cardId);
            if (pending) clearTimeout(pending.timer);
            pendingDeletes.current.delete(cardId);
            setState((current) => {
              if (!current) return current;
              const order = [...(current.order[card.listId] ?? [])];
              order.splice(Math.min(index, order.length), 0, cardId);
              return { ...current, cards: { ...current.cards, [cardId]: card }, order: { ...current.order, [card.listId]: order } };
            });
          },
        },
      });
    },
    [boardId, dispatch, load, t],
  );

  const moveCardTo = useCallback(
    async (cardId: number, destination: Destination, withUndo = true): Promise<CardDetail | null> => {
      const current = stateRef.current;
      const card = current?.cards[cardId];
      if (!current || !card) return null;
      const from = { listId: card.listId, index: openIndexOf(current, cardId) };
      if (destination.boardId !== boardId) {
        const moved = await optimistic(null, () => boardsApi.moveCard(boardId, cardId, destination));
        if (moved) {
          dispatch({ type: "card/remove", cardId });
          toast(t.cardMoved(moved.listTitle));
        }
        return moved;
      }
      const moved = await optimistic({ type: "card/move", cardId, toListId: destination.listId, index: destination.index }, () => boardsApi.moveCard(boardId, cardId, { listId: destination.listId, index: destination.index }));
      if (!moved) return null;
      dispatch({ type: "card/upsert", card: summaryOf(moved) });
      if (withUndo && (from.listId !== destination.listId || from.index !== destination.index))
        toast(t.cardMoved(moved.listTitle), {
          action: {
            label: t.undo,
            onClick: () => void optimistic({ type: "card/move", cardId, toListId: from.listId, index: from.index }, () => boardsApi.moveCard(boardId, cardId, { listId: from.listId, index: from.index })),
          },
        });
      return moved;
    },
    [boardId, dispatch, optimistic, t],
  );

  const addCard = useCallback(
    async (listId: number, title: string, atTop: boolean) => {
      try {
        const detail = await boardsApi.createCard(boardId, listId, title, atTop ? 0 : undefined);
        dispatch({ type: "card/upsert", card: summaryOf(detail), index: atTop ? 0 : undefined });
        return true;
      } catch (error) {
        failToast(error, t);
        return false;
      }
    },
    [boardId, dispatch, t],
  );

  const toggleCollapsed = useCallback(
    (listId: number) =>
      setCollapsed((current) => {
        const next = current.includes(listId) ? current.filter((id) => id !== listId) : [...current, listId];
        writeStored(`sr_board_collapsed_${boardId}`, next);
        return next;
      }),
    [boardId],
  );

  const toggleLabels = useCallback(
    () =>
      setLabelsExpanded((current) => {
        writeStored("sr_board_labels_expanded", !current);
        return !current;
      }),
    [],
  );

  // Phím tắt kiểu Trello. Bỏ qua khi đang gõ, khi có hộp thoại mở, hoặc khi giữ Ctrl/⌘/Alt.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target) || document.querySelector("[role=dialog]")) return;
      const current = stateRef.current;
      if (!current) return;
      const card = hoveredCard.current ? current.cards[hoveredCard.current] : undefined;
      const key = event.key;
      if (key === "?") setHelpOpen(true);
      else if (key === "/") setSearchOpen(true);
      else if (key === "f") setFilterOpen(true);
      else if (key === "x") setFilter(EMPTY_FILTER);
      else if (key === "n") {
        const listId = hoveredList.current ?? openLists(current)[0]?.id;
        if (listId) setComposer({ listId, where: "bottom" });
      } else if (card && key === "e") setQuick({ cardId: card.id, panel: null });
      else if (card && key === "l") setQuick({ cardId: card.id, panel: "labels" });
      else if (card && key === "d") setQuick({ cardId: card.id, panel: "dates" });
      else if (card && key === "c") void archiveCard(card.id);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [archiveCard]);

  if (missing)
    return (
      <div className="p-8 text-ui text-muted-foreground">
        {t.errors.notFound}{" "}
        <Link href={localePath(locale, "/me/boards/")} className="text-primary underline-offset-4 hover:underline">
          {t.back}
        </Link>
      </div>
    );
  if (!state)
    return (
      <div className="flex flex-1 gap-3 p-4" aria-busy="true">
        <span className="sr-only">{t.loading}</span>
        {[0, 1, 2].map((index) => (
          <Skeleton key={index} className="h-64 w-72 shrink-0" />
        ))}
      </div>
    );

  const lists = openLists(state);
  const filterCount = activeFilterCount(filter);
  const countIn = (listId: number) => openCards(state, listId).length;
  const indexOf = (cardId: number) => openIndexOf(state, cardId);
  const board = state.board;

  const parseId = (id: string | number) => Number(String(id).split("-")[1]);
  const listOf = (overId: string | number) => {
    const value = String(overId);
    if (value.startsWith("list-")) return parseId(value);
    const card = state.cards[parseId(value)];
    return card?.listId;
  };

  const onDragStart = (event: DragStartEvent) => {
    dragSnapshot.current = state;
    const value = String(event.active.id);
    setActive({ type: value.startsWith("card-") ? "card" : "list", id: parseId(value) });
  };

  const onDragOver = ({ active: dragged, over }: DragOverEvent) => {
    if (!over || !String(dragged.id).startsWith("card-")) return;
    const cardId = parseId(dragged.id);
    const current = stateRef.current;
    const card = current?.cards[cardId];
    const toList = listOf(over.id);
    if (!current || !card || toList === undefined || toList === card.listId) return;
    const targetCards = openCards(current, toList).filter((other) => other.id !== cardId);
    let index = targetCards.length;
    if (String(over.id).startsWith("card-")) {
      const overIndex = targetCards.findIndex((other) => other.id === parseId(over.id));
      const below = dragged.rect.current.translated && over.rect && dragged.rect.current.translated.top > over.rect.top + over.rect.height / 2;
      index = overIndex < 0 ? targetCards.length : overIndex + (below ? 1 : 0);
    }
    dispatch({ type: "card/move", cardId, toListId: toList, index });
  };

  const onDragEnd = ({ active: dragged, over }: DragEndEvent) => {
    setActive(null);
    const snapshot = dragSnapshot.current;
    dragSnapshot.current = null;
    const current = stateRef.current;
    if (!over || !snapshot || !current) {
      if (snapshot) restore(snapshot);
      return;
    }
    if (String(dragged.id).startsWith("list-")) {
      const listId = parseId(dragged.id);
      const overList = listOf(over.id);
      if (overList === undefined || overList === listId) return;
      const index = openLists(current).findIndex((list) => list.id === overList);
      void optimistic({ type: "list/move", listId, index }, () => boardsApi.moveList(boardId, listId, index));
      return;
    }
    const cardId = parseId(dragged.id);
    const card = current.cards[cardId];
    if (!card) return;
    let index = openIndexOf(current, cardId);
    if (String(over.id).startsWith("card-") && over.id !== dragged.id) {
      const overCard = current.cards[parseId(over.id)];
      if (overCard && overCard.listId === card.listId) index = openCards(current, card.listId).findIndex((other) => other.id === overCard.id);
    }
    const before = snapshot.cards[cardId];
    const beforeIndex = openIndexOf(snapshot, cardId);
    if (before && before.listId === card.listId && beforeIndex === index) {
      restore(snapshot);
      return;
    }
    dispatch({ type: "card/move", cardId, toListId: card.listId, index });
    boardsApi.moveCard(boardId, cardId, { listId: card.listId, index }).then(
      (moved) => dispatch({ type: "card/upsert", card: summaryOf(moved) }),
      (error) => {
        restore(snapshot);
        failToast(error, t);
      },
    );
  };

  const activeCard = active?.type === "card" ? state.cards[active.id] : undefined;
  const activeList = active?.type === "list" ? state.lists.find((list) => list.id === active.id) : undefined;
  const quickCard = quick ? state.cards[quick.cardId] : undefined;

  return (
    <div data-board className="flex min-h-0 flex-1 flex-col pb-16 lg:pb-0" style={{ background: boardTint(board.color) }}>
      <div className="flex h-12 shrink-0 items-center gap-1 border-b border-border px-3 text-foreground sm:px-4">
        <span className="size-4 shrink-0 rounded-[4px] border border-border" style={tileStyle(board.color)} aria-hidden="true" />
        <h1 className="min-w-0 text-item">
          <InlineText value={board.title} max={LIMITS.title} label={t.rename} onSave={(title) => void optimistic({ type: "board", board: { ...board, title } }, () => boardsApi.update(boardId, { title }))} className="max-w-[55vw] truncate rounded-[6px] px-2 py-1 transition-colors hover:bg-foreground/6" inputClassName="rounded-[6px] text-item" />
        </h1>
        <Button type="button" variant="ghost" size="icon-sm" className="rounded-[8px] text-muted-foreground hover:text-foreground" aria-pressed={board.starred} aria-label={board.starred ? t.unstar : t.star} onClick={() => void optimistic({ type: "board", board: { ...board, starred: !board.starred } }, () => boardsApi.update(boardId, { starred: !board.starred }))}>
          <Star className={cn(board.starred ? "fill-amber-400 text-amber-500" : "text-muted-foreground")} />
        </Button>
        <div className="ml-auto flex items-center gap-1">
          <Button type="button" variant="ghost" size="icon-sm" className="rounded-[8px] text-muted-foreground hover:text-foreground" aria-label={t.searchCards} onClick={() => setSearchOpen(true)}>
            <Search />
          </Button>
          <FilterButton open={filterOpen} onOpenChange={setFilterOpen} filter={filter} onChange={setFilter} count={filterCount} state={state} t={t} />
          <Button type="button" variant="ghost" size="icon-sm" className="rounded-[8px] text-muted-foreground hover:text-foreground max-sm:hidden" aria-label={t.shortcuts} onClick={() => setHelpOpen(true)}>
            <Keyboard />
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" className="rounded-[8px] text-muted-foreground hover:text-foreground" aria-label={t.showMenu} onClick={() => setMenuOpen(true)}>
            <MoreHorizontal />
          </Button>
        </div>
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd} onDragCancel={() => { setActive(null); if (dragSnapshot.current) restore(dragSnapshot.current); dragSnapshot.current = null; }}>
        <SortableContext items={lists.map((list) => `list-${list.id}`)} strategy={horizontalListSortingStrategy}>
          <ol className="flex min-h-0 flex-1 snap-x snap-mandatory scroll-px-3 items-start gap-2 overflow-x-auto overscroll-x-contain p-3 sm:snap-none sm:gap-3 sm:px-4" aria-label={board.title}>
            {lists.map((list) => {
              const all = openCards(state, list.id);
              const visible = filterCount ? all.filter((card) => matchesFilter(card, filter, today)) : all;
              return (
                <ListColumn
                  key={list.id}
                  list={list}
                  cards={visible}
                  totalOpen={all.length}
                  otherLists={lists.filter((other) => other.id !== list.id)}
                  collapsed={collapsed.includes(list.id)}
                  composer={composer?.listId === list.id ? composer.where : null}
                  setComposer={(where) => setComposer(where ? { listId: list.id, where } : null)}
                  onHover={(listId) => (hoveredList.current = listId)}
                  t={t}
                  actions={{
                    rename: (title) => void optimistic({ type: "list/upsert", list: { ...list, title } }, () => boardsApi.updateList(boardId, list.id, { title })),
                    addCard: (title, atTop) => addCard(list.id, title, atTop),
                    copy: (title) => void optimistic(null, () => boardsApi.copyList(boardId, list.id, title)).then((detail) => detail && dispatch({ type: "load", detail })),
                    moveAll: (toListId) => void optimistic(null, () => boardsApi.moveAllCards(boardId, list.id, toListId)).then((detail) => detail && dispatch({ type: "load", detail })),
                    archiveAll: () => void optimistic(null, () => boardsApi.archiveAllCards(boardId, list.id)).then((detail) => detail && dispatch({ type: "load", detail })),
                    sort: (by) => void optimistic(null, () => boardsApi.sortList(boardId, list.id, by)).then((detail) => detail && dispatch({ type: "load", detail })),
                    archive: async () => {
                      const ok = await optimistic({ type: "list/upsert", list: { ...list, archived: true } }, () => boardsApi.updateList(boardId, list.id, { archived: true }));
                      if (ok)
                        toast(t.listArchived, {
                          action: { label: t.undo, onClick: () => void optimistic({ type: "list/upsert", list: { ...list, archived: false } }, () => boardsApi.updateList(boardId, list.id, { archived: false })) },
                        });
                    },
                    toggleCollapsed: () => toggleCollapsed(list.id),
                  }}
                  renderCard={(card: CardSummary) => (
                    <SortableCard
                      key={card.id}
                      card={card}
                      labels={labelsById}
                      labelsExpanded={labelsExpanded}
                      onToggleLabels={toggleLabels}
                      onOpen={() => openCard(card.id)}
                      onQuickEdit={() => setQuick({ cardId: card.id, panel: null })}
                      onHover={(cardId) => (hoveredCard.current = cardId)}
                      today={today}
                      locale={locale}
                      t={t}
                    />
                  )}
                />
              );
            })}
            <AddListColumn key="add-list"
              t={t}
              disabled={state.lists.length >= LIMITS.lists}
              onAdd={async (title) => {
                const list = await optimistic(null, () => boardsApi.createList(boardId, title));
                if (list) dispatch({ type: "list/upsert", list });
                return !!list;
              }}
            />
            <li aria-hidden="true" className="w-px shrink-0" />
          </ol>
        </SortableContext>
        <DragOverlay>
          {activeCard ? (
            <CardFace card={activeCard} labels={labelsById} labelsExpanded={labelsExpanded} onToggleLabels={() => {}} onOpen={() => {}} onQuickEdit={() => {}} onHover={() => {}} today={today} locale={locale} t={t} isOverlay />
          ) : activeList ? (
            <div className="w-[272px] rotate-2 rounded-[12px] bg-muted px-3 py-2 text-ui font-semibold text-foreground shadow-[0_8px_24px_rgb(15_23_42/0.18)]">{activeList.title}</div>
          ) : null}
        </DragOverlay>
      </DndContext>

      <CardDialog
        boardId={boardId}
        cardId={openCardId}
        lists={state.lists}
        labels={state.labels}
        countIn={countIn}
        indexOf={indexOf}
        today={today}
        locale={locale}
        t={t}
        onClose={() => openCard(null)}
        onChanged={onChanged}
        onLabel={(label) => dispatch({ type: "label/upsert", label })}
        onLabelRemoved={(labelId) => dispatch({ type: "label/remove", labelId })}
        onArchive={archiveCard}
        onDelete={deleteCard}
        onMove={(cardId, destination) => moveCardTo(cardId, destination)}
        onCopied={(copy) => {
          if (copy.boardId === boardId) dispatch({ type: "card/upsert", card: summaryOf(copy) });
          toast.success(t.copyCard);
        }}
      />
      <QuickEdit
        card={quickCard ?? null}
        panel={quick?.panel ?? null}
        boardId={boardId}
        lists={state.lists}
        labels={state.labels}
        countIn={countIn}
        indexOf={indexOf}
        onClose={() => setQuick(null)}
        onOpenCard={openCard}
        onChanged={onChanged}
        onLabel={(label) => dispatch({ type: "label/upsert", label })}
        onLabelRemoved={(labelId) => dispatch({ type: "label/remove", labelId })}
        onArchive={archiveCard}
        onMove={(cardId, destination) => moveCardTo(cardId, destination)}
        t={t}
      />
      <BoardMenu
        open={menuOpen}
        onOpenChange={setMenuOpen}
        state={state}
        t={t}
        actions={{
          recolor: (color) => void optimistic({ type: "board", board: { ...board, color } }, () => boardsApi.update(boardId, { color })),
          onLabel: (label) => dispatch({ type: "label/upsert", label }),
          onLabelRemoved: (labelId) => dispatch({ type: "label/remove", labelId }),
          restoreCard: (cardId) => {
            const card = state.cards[cardId];
            if (card) void optimistic({ type: "card/upsert", card: { ...card, archived: false } }, () => boardsApi.updateCard(boardId, cardId, { archived: false }));
          },
          deleteCard: (cardId) => void optimistic({ type: "card/remove", cardId }, () => boardsApi.deleteCard(boardId, cardId)),
          restoreList: (listId) => {
            const list = state.lists.find((other) => other.id === listId);
            if (list) void optimistic({ type: "list/upsert", list: { ...list, archived: false } }, () => boardsApi.updateList(boardId, listId, { archived: false }));
          },
          deleteList: (listId) => void optimistic({ type: "list/remove", listId }, () => boardsApi.deleteList(boardId, listId)),
          copyBoard: async (title) => {
            const copy = await optimistic(null, () => boardsApi.copy(boardId, title));
            if (copy) {
              toast.success(t.boardCopied);
              setMenuOpen(false);
              router.push(localePath(locale, `/me/boards/${copy.id}/`));
            }
          },
          importInto: () => {
            setMenuOpen(false);
            setImportOpen(true);
          },
          closeBoard: async () => {
            if (await optimistic({ type: "board", board: { ...board, archived: true } }, () => boardsApi.update(boardId, { archived: true }))) router.push(localePath(locale, "/me/boards/"));
          },
          deleteBoard: async () => {
            if ((await optimistic(null, () => boardsApi.remove(boardId))) !== null) router.push(localePath(locale, "/me/boards/"));
          },
        }}
      />
      <SearchDialog open={searchOpen} onOpenChange={setSearchOpen} locale={locale} t={t} />
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} intoBoardId={boardId} onImported={load} t={t} />
      <ShortcutsDialog open={helpOpen} onOpenChange={setHelpOpen} t={t} />
    </div>
  );
}

function FilterButton({ open, onOpenChange, filter, onChange, count, state, t }: { open: boolean; onOpenChange: (open: boolean) => void; filter: CardFilter; onChange: (filter: CardFilter) => void; count: number; state: BoardState; t: BoardStrings }) {
  const toggle = <K extends "labels" | "due">(key: K, value: K extends "labels" ? number : DueFilter) => {
    const list = filter[key] as (typeof value)[];
    onChange({ ...filter, [key]: list.includes(value) ? list.filter((item) => item !== value) : [...list, value] });
  };
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="sm" className={cn("rounded-[8px] text-muted-foreground hover:text-foreground", count > 0 && "bg-primary-light text-primary hover:bg-primary-light hover:text-primary")}>
          <Filter />
          <span className="max-sm:sr-only">{t.filter}</span>
          {count > 0 && <span className="rounded-full bg-primary px-1.5 text-tag text-primary-foreground tabular-nums">{count}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="grid w-80 gap-4">
        <label className="grid gap-1 text-label text-muted-foreground">
          {t.filterKeyword}
          <Input autoFocus value={filter.text} placeholder={t.filterKeywordHint} onChange={(event) => onChange({ ...filter, text: event.target.value })} />
        </label>
        {state.labels.length > 0 && (
          <fieldset className="grid gap-1.5">
            <legend className="mb-1 text-label text-muted-foreground">{t.filterLabels}</legend>
            {state.labels.map((label) => (
              <label key={label.id} className="flex items-center gap-2">
                <input type="checkbox" className="size-4 accent-primary" checked={filter.labels.includes(label.id)} onChange={() => toggle("labels", label.id)} />
                <LabelChip name={label.name || t.noLabelName} color={label.color} expanded className="h-7 flex-1 px-2 text-ui" />
              </label>
            ))}
          </fieldset>
        )}
        <fieldset className="grid gap-1.5">
          <legend className="mb-1 text-label text-muted-foreground">{t.filterDue}</legend>
          {(["overdue", "week", "none", "done"] as const).map((due) => (
            <label key={due} className="flex items-center gap-2 text-ui">
              <input type="checkbox" className="size-4 accent-primary" checked={filter.due.includes(due)} onChange={() => toggle("due", due)} />
              {t.dueFilters[due]}
            </label>
          ))}
        </fieldset>
        {count > 0 && (
          <Button type="button" variant="secondary" size="sm" onClick={() => onChange(EMPTY_FILTER)}>
            {t.clearFilter}
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}

function ShortcutsDialog({ open, onOpenChange, t }: { open: boolean; onOpenChange: (open: boolean) => void; t: BoardStrings }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" aria-describedby={undefined}>
        <DialogTitle>{t.shortcuts}</DialogTitle>
        <dl className="grid grid-cols-[3.5rem_1fr] gap-x-3 gap-y-2 text-ui">
          {t.shortcutList.map(([key, description]) => (
            <div key={key} className="contents">
              <dt>
                <kbd className="inline-flex min-w-7 justify-center border border-border-strong bg-secondary px-1.5 py-0.5 font-mono text-meta">{key}</kbd>
              </dt>
              <dd className="text-foreground">{description}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
