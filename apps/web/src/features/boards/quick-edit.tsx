"use client";

import { Archive, ArrowRight, Clock, CreditCard, Tag } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { boardsApi } from "./api";
import { failToast } from "./bits";
import { DatesEditor, DestinationPicker, LabelPicker, type Destination } from "./pickers";
import type { BoardStrings } from "./strings";
import type { CardDetail, CardPatch, CardSummary, Label, ListView } from "./types";
import { LIMITS } from "./types";

export type QuickPanel = "labels" | "dates" | "move" | null;

// "Sửa nhanh" (bút chì trên thẻ, phím E / L / D): đổi tên, nhãn, ngày, chuyển, lưu trữ, mà không mở cả thẻ.
export function QuickEdit({ card, panel, boardId, lists, labels, countIn, indexOf, onClose, onOpenCard, onChanged, onLabel, onLabelRemoved, onArchive, onMove, t }: {
  card: CardSummary | null;
  panel: QuickPanel;
  boardId: number;
  lists: ListView[];
  labels: Label[];
  countIn: (listId: number) => number;
  indexOf: (cardId: number) => number;
  onClose: () => void;
  onOpenCard: (cardId: number) => void;
  onChanged: (detail: CardDetail) => void;
  onLabel: (label: Label) => void;
  onLabelRemoved: (labelId: number) => void;
  onArchive: (cardId: number) => void;
  onMove: (cardId: number, destination: Destination) => Promise<CardDetail | null>;
  t: BoardStrings;
}) {
  return (
    <Dialog open={!!card} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md" aria-describedby={undefined}>
        <DialogTitle>{t.quickEdit}</DialogTitle>
        {card && <QuickBody key={`${card.id}-${panel}`} card={card} initialPanel={panel} boardId={boardId} lists={lists} labels={labels} countIn={countIn} indexOf={indexOf} onClose={onClose} onOpenCard={onOpenCard} onChanged={onChanged} onLabel={onLabel} onLabelRemoved={onLabelRemoved} onArchive={onArchive} onMove={onMove} t={t} />}
      </DialogContent>
    </Dialog>
  );
}

function QuickBody({ card, initialPanel, boardId, lists, labels, countIn, indexOf, onClose, onOpenCard, onChanged, onLabel, onLabelRemoved, onArchive, onMove, t }: Omit<Parameters<typeof QuickEdit>[0], "card" | "panel"> & { card: CardSummary; initialPanel: QuickPanel }) {
  const [title, setTitle] = useState(card.title);
  const [panel, setPanel] = useState<QuickPanel>(initialPanel);
  const initial: Destination = { boardId, listId: card.listId, index: Math.max(0, indexOf(card.id)) };
  const [destination, setDestination] = useState<Destination>(initial);

  const patch = async (body: CardPatch) => {
    try {
      onChanged(await boardsApi.updateCard(boardId, card.id, body));
      return true;
    } catch (error) {
      failToast(error, t);
      return false;
    }
  };
  const saveTitle = async () => {
    const value = title.trim();
    if (value && value !== card.title && !(await patch({ title: value }))) return;
    onClose();
  };
  const tab = (key: Exclude<QuickPanel, null>, icon: React.ReactNode, label: string) => (
    <Button type="button" variant={panel === key ? "default" : "secondary"} size="sm" className="justify-start" onClick={() => setPanel(panel === key ? null : key)}>
      {icon}
      {label}
    </Button>
  );

  return (
    <div className="grid gap-3">
      <textarea
        autoFocus={!initialPanel}
        value={title}
        maxLength={LIMITS.cardTitle}
        rows={3}
        aria-label={t.rename}
        className="w-full resize-none border border-ring bg-background px-3 py-2 text-desc text-foreground outline-none"
        onChange={(event) => setTitle(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            void saveTitle();
          }
        }}
      />
      <div className="grid grid-cols-2 gap-1.5">
        <Button type="button" size="sm" onClick={() => void saveTitle()}>
          {t.save}
        </Button>
        <Button type="button" variant="secondary" size="sm" className="justify-start" onClick={() => { onClose(); onOpenCard(card.id); }}>
          <CreditCard />
          {t.openCard}
        </Button>
        {tab("labels", <Tag />, t.labels)}
        {tab("dates", <Clock />, t.dates)}
        {tab("move", <ArrowRight />, t.move)}
        <Button type="button" variant="secondary" size="sm" className="justify-start" onClick={() => { onClose(); onArchive(card.id); }}>
          <Archive />
          {t.archive}
        </Button>
      </div>
      {panel === "labels" && (
        <LabelPicker boardId={boardId} labels={labels} selected={card.labelIds} onToggle={(labelId) => patch({ labelIds: card.labelIds.includes(labelId) ? card.labelIds.filter((id) => id !== labelId) : [...card.labelIds, labelId] })} onLabel={onLabel} onLabelRemoved={onLabelRemoved} t={t} />
      )}
      {panel === "dates" && <DatesEditor start={card.startDate} due={card.dueDate} done={card.done} t={t} onSave={async (body) => { if (await patch(body)) setPanel(null); }} />}
      {panel === "move" && (
        <div className="grid gap-2">
          <DestinationPicker currentBoardId={boardId} currentLists={lists} countIn={countIn} initial={initial} value={destination} onChange={setDestination} t={t} />
          <Button type="button" size="sm" disabled={!destination.listId} onClick={async () => { if (await onMove(card.id, destination)) onClose(); }}>
            {t.move}
          </Button>
        </div>
      )}
    </div>
  );
}
