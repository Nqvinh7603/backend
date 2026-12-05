"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { AlertCircle, AlignLeft, CheckCircle2, CheckSquare, Clock, MessageSquare, Pencil } from "lucide-react";
import type { CSSProperties, MouseEvent } from "react";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { LabelChip } from "./bits";
import { coverStyle } from "./colors";
import { dueState } from "./filter";
import type { BoardStrings } from "./strings";
import type { CardSummary, Label } from "./types";

export function shortDate(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(intlLocale(locale), { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
}

export type CardFrontProps = {
  card: CardSummary;
  labels: Map<number, Label>;
  labelsExpanded: boolean;
  onToggleLabels: () => void;
  onOpen: () => void;
  onQuickEdit: (anchor: HTMLElement) => void;
  onHover: (cardId: number | null) => void;
  today: string;
  locale: Locale;
  t: BoardStrings;
};

// Mặt trước của thẻ như Trello: bìa màu, dải nhãn (bấm để hiện tên), tiêu đề, các huy hiệu; bút chì "Sửa nhanh" khi trỏ chuột.
export function CardFace({ card, labels, labelsExpanded, onToggleLabels, onOpen, onQuickEdit, onHover, today, locale, t, isOverlay = false }: CardFrontProps & { isOverlay?: boolean }) {
  const state = dueState(card, today);
  const cardLabels = card.labelIds.map((id) => labels.get(id)).filter((label): label is Label => !!label);
  const checklistDone = card.checkTotal > 0 && card.checkDone === card.checkTotal;
  const stop = (event: MouseEvent) => event.stopPropagation();
  const dueLabel = state === "overdue" ? t.overdueBadge : state === "soon" ? t.soonBadge : state === "done" ? t.doneBadge : "";
  return (
    <div
      className={cn(
        "group/card relative overflow-hidden rounded-[8px] border border-border bg-card text-left text-foreground shadow-[0_1px_1px_rgb(15_23_42/0.06)] outline-none transition-[transform,box-shadow,border-color] duration-150 hover:-translate-y-px hover:border-border-strong hover:shadow-[0_2px_6px_rgb(15_23_42/0.08)]",
        isOverlay && "rotate-2 shadow-[0_8px_24px_rgb(15_23_42/0.18)]",
      )}
      onMouseEnter={() => onHover(card.id)}
      onMouseLeave={() => onHover(null)}
    >
      {card.cover && <div className="h-8" style={coverStyle(card.cover)} aria-hidden="true" />}
      <button type="button" className="grid w-full gap-1.5 px-2.5 py-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset" onClick={onOpen} data-card-open={card.id}>
        {cardLabels.length > 0 && (
          <span className="flex flex-wrap gap-1" onClick={(event) => { stop(event); onToggleLabels(); }} role="presentation">
            {cardLabels.map((label) => (
              <LabelChip key={label.id} name={label.name} color={label.color} expanded={labelsExpanded} />
            ))}
          </span>
        )}
        <span className="block pr-5 text-board break-words text-foreground">{card.title}</span>
        {(state || card.hasDescription || card.comments > 0 || card.checkTotal > 0) && (
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-meta text-muted-foreground tabular-nums">
            {state && card.dueDate && (
              <span
                className={cn(
                  "inline-flex h-5 items-center gap-1 rounded-full px-1.5 font-medium",
                  state === "later" && "bg-secondary",
                  state === "overdue" && "bg-destructive/12 text-destructive",
                  state === "soon" && "bg-warning-bg text-warning",
                  state === "done" && "bg-success-bg text-success",
                )}
                title={dueLabel || undefined}
              >
                {state === "done" ? <CheckCircle2 className="size-3.5" aria-hidden="true" /> : state === "overdue" ? <AlertCircle className="size-3.5" aria-hidden="true" /> : <Clock className="size-3.5" aria-hidden="true" />}
                {card.startDate ? `${shortDate(card.startDate, locale)} – ` : ""}
                {shortDate(card.dueDate, locale)}
                {dueLabel && <span className="sr-only">{dueLabel}</span>}
              </span>
            )}
            {card.hasDescription && <AlignLeft className="size-3.5" aria-label={t.description} />}
            {card.comments > 0 && (
              <span className="inline-flex items-center gap-1" aria-label={`${t.comment}: ${card.comments}`}>
                <MessageSquare className="size-3.5" aria-hidden="true" />
                {card.comments}
              </span>
            )}
            {card.checkTotal > 0 && (
              <span className={cn("inline-flex h-5 items-center gap-1 rounded-full", checklistDone && "bg-success-bg px-1.5 font-medium text-success")} aria-label={`${t.checklist}: ${card.checkDone}/${card.checkTotal}`}>
                <CheckSquare className="size-3.5" aria-hidden="true" />
                {card.checkDone}/{card.checkTotal}
              </span>
            )}
          </span>
        )}
      </button>
      {!isOverlay && (
        <button
          type="button"
          aria-label={`${t.quickEdit}: ${card.title}`}
          className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-[6px] bg-card text-muted-foreground opacity-0 transition-opacity group-hover/card:opacity-100 hover:bg-item-hover hover:text-foreground focus-visible:opacity-100 max-lg:opacity-60 max-lg:bg-transparent"
          onClick={(event) => onQuickEdit(event.currentTarget.closest("[data-card]") as HTMLElement)}
        >
          <Pencil className="size-3.5" />
        </button>
      )}
    </div>
  );
}

// Thẻ kéo được (dnd-kit): chuột kéo sau 5px, cảm ứng nhấn giữ 250ms, bàn phím Space/Enter rồi mũi tên.
export function SortableCard(props: CardFrontProps & { disabled?: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: `card-${props.card.id}`, data: { type: "card", listId: props.card.listId }, disabled: props.disabled });
  const style: CSSProperties = { transform: CSS.Translate.toString(transform), transition };
  return (
    <li ref={setNodeRef} style={style} data-card={props.card.id} className={cn("touch-manipulation", isDragging && "rounded-[8px] bg-foreground/8 [&>*]:invisible")} {...attributes} {...listeners}>
      <CardFace {...props} />
    </li>
  );
}
