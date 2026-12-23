"use client";

import { ArrowLeft, Archive, Copy, FileJson, Palette, Tag, Trash2, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { InlineConfirm, Swatches } from "./bits";
import { BOARD_COLORS } from "./colors";
import { LabelPicker } from "./pickers";
import type { BoardState } from "./state";
import type { BoardStrings } from "./strings";
import type { Label } from "./types";
import { LIMITS } from "./types";

type View = "main" | "background" | "labels" | "archived" | "copy";

export type BoardMenuActions = {
  recolor: (color: string) => void;
  onLabel: (label: Label) => void;
  onLabelRemoved: (labelId: number) => void;
  restoreCard: (cardId: number) => void;
  deleteCard: (cardId: number) => void;
  restoreList: (listId: number) => void;
  deleteList: (listId: number) => void;
  copyBoard: (title: string) => void;
  importInto: () => void;
  closeBoard: () => void;
  deleteBoard: () => void;
};

// Menu bảng (bên phải, như Trello): màu nền, nhãn, mục đã lưu trữ (khôi phục / xoá vĩnh viễn), sao chép, nhập JSON, đóng, xoá.
export function BoardMenu({ open, onOpenChange, state, actions, t }: { open: boolean; onOpenChange: (open: boolean) => void; state: BoardState; actions: BoardMenuActions; t: BoardStrings }) {
  const [view, setView] = useState<View>("main");
  const [archivedTab, setArchivedTab] = useState<"cards" | "lists">("cards");
  const [copyTitle, setCopyTitle] = useState("");
  const archivedCards = Object.values(state.cards).filter((card) => card.archived);
  const archivedLists = state.lists.filter((list) => list.archived);
  const listTitle = (listId: number) => state.lists.find((list) => list.id === listId)?.title ?? "";
  const titles: Record<View, string> = { main: t.menu, background: t.background, labels: t.labels, archived: t.archivedItems, copy: t.copyBoard };
  const row = "flex w-full items-center gap-3 px-3 py-2.5 text-left text-ui hover:bg-item-hover";

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (next) setView("main");
      }}
    >
      <SheetContent side="right" showCloseButton={false} className="w-full gap-0 p-0 sm:max-w-sm">
        <div className="flex items-center gap-2 border-b border-border px-3 py-3">
          {view !== "main" ? (
            <Button type="button" variant="ghost" size="icon-sm" aria-label={t.cancel} onClick={() => setView("main")}>
              <ArrowLeft />
            </Button>
          ) : (
            <span className="size-9" />
          )}
          <SheetTitle className="flex-1 text-center text-ui font-semibold">{titles[view]}</SheetTitle>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={t.close} onClick={() => onOpenChange(false)}>
            <X />
          </Button>
        </div>
        <SheetDescription className="sr-only">{state.board.title}</SheetDescription>
        <div className="flex-1 overflow-y-auto p-3">
          {view === "main" && (
            <div className="grid gap-1">
              <button type="button" className={row} onClick={() => setView("background")}>
                <Palette className="size-4" aria-hidden="true" />
                {t.background}
              </button>
              <button type="button" className={row} onClick={() => setView("labels")}>
                <Tag className="size-4" aria-hidden="true" />
                {t.labels}
              </button>
              <button type="button" className={row} onClick={() => setView("archived")}>
                <Archive className="size-4" aria-hidden="true" />
                {t.archivedItems}
                <span className="ml-auto text-meta text-muted-foreground tabular-nums">{archivedCards.length + archivedLists.length}</span>
              </button>
              <button type="button" className={row} onClick={() => { setCopyTitle(t.copyOf(state.board.title).slice(0, LIMITS.title)); setView("copy"); }}>
                <Copy className="size-4" aria-hidden="true" />
                {t.copyBoard}
              </button>
              <button type="button" className={row} onClick={actions.importInto}>
                <FileJson className="size-4" aria-hidden="true" />
                {t.importInto}
              </button>
              <div className="my-2 border-t border-border" />
              <button type="button" className={row} onClick={actions.closeBoard}>
                <Archive className="size-4" aria-hidden="true" />
                <span>
                  {t.closeBoard}
                  <span className="block text-meta text-muted-foreground">{t.closeBoardHint}</span>
                </span>
              </button>
              <InlineConfirm label={<><Trash2 className="size-4" /> {t.deleteBoard}</>} question={t.deleteBoardConfirm} confirmLabel={t.confirmDelete} cancelLabel={t.cancel} className="mt-1 w-full justify-start" onConfirm={actions.deleteBoard} />
            </div>
          )}
          {view === "background" && <Swatches colors={BOARD_COLORS} value={state.board.color} onChange={actions.recolor} kind="board" label={t.background} />}
          {view === "labels" && <LabelPicker boardId={state.board.id} labels={state.labels} onLabel={actions.onLabel} onLabelRemoved={actions.onLabelRemoved} t={t} />}
          {view === "copy" && (
            <form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); if (copyTitle.trim()) actions.copyBoard(copyTitle.trim()); }}>
              <label className="grid gap-1 text-label text-muted-foreground">
                {t.boardTitle}
                <Input autoFocus value={copyTitle} maxLength={LIMITS.title} onChange={(event) => setCopyTitle(event.target.value)} />
              </label>
              <Button type="submit" size="sm">
                {t.copy}
              </Button>
            </form>
          )}
          {view === "archived" && (
            <div className="grid gap-3">
              <div role="tablist" className="grid grid-cols-2 overflow-clip rounded-lg border border-border text-ui">
                {(["cards", "lists"] as const).map((tab) => (
                  <button key={tab} type="button" role="tab" aria-selected={archivedTab === tab} className={cn("py-1.5", archivedTab === tab ? "bg-secondary font-semibold" : "text-muted-foreground")} onClick={() => setArchivedTab(tab)}>
                    {tab === "cards" ? `${t.archivedCards} (${archivedCards.length})` : `${t.archivedLists} (${archivedLists.length})`}
                  </button>
                ))}
              </div>
              {(archivedTab === "cards" ? archivedCards.length : archivedLists.length) === 0 && <p className="text-ui text-muted-foreground">{t.nothingArchived}</p>}
              <ul className="grid gap-2">
                {archivedTab === "cards"
                  ? archivedCards.map((card) => (
                      <li key={card.id} className="grid gap-2 border border-border bg-card p-3">
                        <p className="text-ui font-semibold">{card.title}</p>
                        <p className="text-meta text-muted-foreground">{t.inListOf(listTitle(card.listId))}</p>
                        <div className="flex flex-wrap gap-2">
                          <Button type="button" variant="secondary" size="sm" onClick={() => actions.restoreCard(card.id)}>
                            {t.restore}
                          </Button>
                          <InlineConfirm label={t.deleteForever} question={t.deleteCardConfirm} confirmLabel={t.confirmDelete} cancelLabel={t.cancel} onConfirm={() => actions.deleteCard(card.id)} />
                        </div>
                      </li>
                    ))
                  : archivedLists.map((list) => (
                      <li key={list.id} className="grid gap-2 border border-border bg-card p-3">
                        <p className="text-ui font-semibold">{list.title}</p>
                        <div className="flex flex-wrap gap-2">
                          <Button type="button" variant="secondary" size="sm" onClick={() => actions.restoreList(list.id)}>
                            {t.restore}
                          </Button>
                          <InlineConfirm label={t.deleteForever} question={t.deleteForever + "?"} confirmLabel={t.confirmDelete} cancelLabel={t.cancel} onConfirm={() => actions.deleteList(list.id)} />
                        </div>
                      </li>
                    ))}
              </ul>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
