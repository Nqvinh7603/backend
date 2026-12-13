"use client";

import { ArrowLeft, Check, Pencil } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/ui/option-select";
import { boardsApi } from "./api";
import { failToast, InlineConfirm, Swatches } from "./bits";
import { LABEL_COLORS, softLabel } from "./colors";
import type { BoardStrings } from "./strings";
import type { BoardSummary, Label, ListView } from "./types";
import { LIMITS } from "./types";

// Bảng chọn nhãn như Trello: tích nhãn cho thẻ, sửa / tạo / xoá nhãn của bảng ngay trong bảng chọn.
export function LabelPicker({ boardId, labels, selected, onToggle, onLabel, onLabelRemoved, t }: { boardId: number; labels: Label[]; selected?: number[]; onToggle?: (labelId: number) => void; onLabel: (label: Label) => void; onLabelRemoved: (labelId: number) => void; t: BoardStrings }) {
  const [editing, setEditing] = useState<Label | "new" | null>(null);
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>("green");
  const [busy, setBusy] = useState(false);

  const open = (label: Label | "new") => {
    setEditing(label);
    setName(label === "new" ? "" : label.name);
    setColor(label === "new" ? LABEL_COLORS[labels.length % LABEL_COLORS.length] : label.color);
  };

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      const label = editing === "new" ? await boardsApi.createLabel(boardId, name.trim(), color) : await boardsApi.updateLabel(boardId, editing.id, { name: name.trim(), color });
      onLabel(label);
      if (editing === "new" && onToggle) onToggle(label.id);
      setEditing(null);
    } catch (error) {
      failToast(error, t);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (label: Label) => {
    try {
      await boardsApi.deleteLabel(boardId, label.id);
      onLabelRemoved(label.id);
      setEditing(null);
    } catch (error) {
      failToast(error, t);
    }
  };

  if (editing)
    return (
      <div className="grid gap-3">
        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" size="icon-xs" aria-label={t.cancel} onClick={() => setEditing(null)}>
            <ArrowLeft />
          </Button>
          <p className="text-label text-muted-foreground">{editing === "new" ? t.createLabel : t.editLabel}</p>
        </div>
        <div className="flex h-8 items-center rounded-full px-3 text-ui font-medium" style={softLabel(color)}>
          {name || " "}
        </div>
        <label className="grid gap-1 text-label text-muted-foreground">
          {t.labelName}
          <Input value={name} maxLength={LIMITS.labelName} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => event.key === "Enter" && save()} autoFocus />
        </label>
        <Swatches colors={LABEL_COLORS} value={color} onChange={setColor} kind="label" label={t.labelName} />
        <div className="flex flex-wrap items-start justify-between gap-2">
          <Button type="button" size="sm" disabled={busy} onClick={save}>
            {editing === "new" ? t.createLabel : t.save}
          </Button>
          {editing !== "new" && <InlineConfirm label={t.delete} question={t.deleteLabel + "?"} confirmLabel={t.confirmDelete} cancelLabel={t.cancel} onConfirm={() => remove(editing)} />}
        </div>
      </div>
    );

  return (
    <div className="grid gap-2">
      <p className="text-label text-muted-foreground">{t.labels}</p>
      <ul className="grid gap-1">
        {labels.map((label) => {
          const checked = selected?.includes(label.id) ?? false;
          return (
            <li key={label.id} className="flex items-center gap-2">
              {onToggle && (
                <Checkbox checked={checked} aria-label={label.name || label.color} onCheckedChange={() => onToggle(label.id)} />
              )}
              <button type="button" className="flex h-8 min-w-0 flex-1 items-center rounded-full px-3 text-left text-ui font-medium" style={softLabel(label.color)} onClick={() => (onToggle ? onToggle(label.id) : open(label))}>
                <span className="truncate">{label.name || " "}</span>
                {checked && <Check className="ml-auto size-4 shrink-0" />}
              </button>
              <Button type="button" variant="ghost" size="icon-xs" aria-label={`${t.editLabel} ${label.name}`} onClick={() => open(label)}>
                <Pencil />
              </Button>
            </li>
          );
        })}
      </ul>
      <Button type="button" variant="secondary" size="sm" onClick={() => open("new")}>
        {t.createLabel}
      </Button>
    </div>
  );
}

// Ngày bắt đầu (tuỳ chọn), ngày hết hạn và ô "Đã xong".
export function DatesEditor({ start, due, done, onSave, t }: { start: string | null; due: string | null; done: boolean; onSave: (patch: { startDate: string; dueDate: string; done?: boolean }) => void; t: BoardStrings }) {
  const [startDate, setStartDate] = useState(start ?? "");
  const [dueDate, setDueDate] = useState(due ?? "");
  const [isDone, setDone] = useState(done);
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({ startDate, dueDate, done: isDone });
      }}
    >
      <div className="grid gap-1">
        <label htmlFor="board-card-start" className="text-label text-muted-foreground">
          {t.startDate}
        </label>
        <DatePicker id="board-card-start" locale={t.locale} value={startDate} max={dueDate || undefined} onChange={setStartDate} />
      </div>
      <div className="grid gap-1">
        <label htmlFor="board-card-due" className="text-label text-muted-foreground">
          {t.dueDate}
        </label>
        <DatePicker id="board-card-due" locale={t.locale} value={dueDate} min={startDate || undefined} onChange={setDueDate} autoFocus />
      </div>
      <label className="flex items-center gap-2 text-ui">
        <Checkbox checked={isDone} onCheckedChange={(checked) => setDone(checked === true)} />
        {t.markDone}
      </label>
      <div className="flex gap-2">
        <Button type="submit" size="sm">
          {t.save}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => onSave({ startDate: "", dueDate: "" })}>
          {t.removeDates}
        </Button>
      </div>
    </form>
  );
}

export function CoverPicker({ value, onChange, t }: { value: string | null; onChange: (cover: string) => void; t: BoardStrings }) {
  return (
    <div className="grid gap-2">
      <p className="text-label text-muted-foreground">{t.cover}</p>
      <Swatches colors={LABEL_COLORS} value={value} onChange={onChange} kind="label" label={t.cover} />
      {value && (
        <Button type="button" variant="ghost" size="sm" onClick={() => onChange("")}>
          {t.removeCover}
        </Button>
      )}
    </div>
  );
}

export type Destination = { boardId: number; listId: number; index: number };

// Chọn bảng / danh sách / vị trí cho "Chuyển" và "Sao chép". Bảng hiện tại dùng dữ liệu sẵn có; bảng khác tải khi chọn.
export function DestinationPicker({ currentBoardId, currentLists, countIn, initial, value, onChange, t }: { currentBoardId: number; currentLists: ListView[]; countIn: (listId: number) => number; initial: Destination; value: Destination; onChange: (value: Destination) => void; t: BoardStrings }) {
  const [boards, setBoards] = useState<BoardSummary[] | null>(null);
  const [remote, setRemote] = useState<{ boardId: number; lists: ListView[]; counts: Record<number, number> } | null>(null);
  useEffect(() => {
    boardsApi.list().then((all) => setBoards(all.filter((board) => !board.archived || board.id === currentBoardId))).catch(() => setBoards([]));
  }, [currentBoardId]);
  useEffect(() => {
    if (value.boardId === currentBoardId || remote?.boardId === value.boardId) return;
    let alive = true;
    boardsApi.get(value.boardId).then((detail) => {
      if (!alive) return;
      const counts: Record<number, number> = {};
      for (const card of detail.cards) if (!card.archived) counts[card.listId] = (counts[card.listId] ?? 0) + 1;
      const lists = detail.lists.filter((list) => !list.archived);
      setRemote({ boardId: detail.board.id, lists, counts });
      onChange({ boardId: detail.board.id, listId: lists[0]?.id ?? 0, index: 0 });
    });
    return () => {
      alive = false;
    };
  }, [value.boardId, currentBoardId, remote?.boardId, onChange]);

  const uid = useId();
  const isCurrent = value.boardId === currentBoardId;
  const lists = isCurrent ? currentLists.filter((list) => !list.archived) : remote?.boardId === value.boardId ? remote.lists : [];
  const count = isCurrent ? countIn(value.listId) - (value.listId === initial.listId && value.boardId === initial.boardId ? 1 : 0) : (remote?.counts[value.listId] ?? 0);
  const positions = Array.from({ length: Math.max(0, count) + 1 }, (_, index) => index);
  const select = "h-9 md:h-9";
  const label = "text-label text-muted-foreground";
  const boardOptions = boards ? boards.map((board) => ({ value: String(board.id), label: board.title })) : [{ value: String(currentBoardId), label: "…" }];
  return (
    <div className="grid gap-2">
      <div className="grid gap-1">
        <label htmlFor={`${uid}-board`} className={label}>
          {t.board}
        </label>
        <OptionSelect id={`${uid}-board`} className={select} value={String(value.boardId)} options={boardOptions} onValueChange={(next) => onChange({ boardId: Number(next), listId: Number(next) === currentBoardId ? (currentLists.find((list) => !list.archived)?.id ?? 0) : 0, index: 0 })} />
      </div>
      <div className="grid grid-cols-[1fr_6rem] gap-2">
        <div className="grid min-w-0 gap-1">
          <label htmlFor={`${uid}-list`} className={label}>
            {t.list}
          </label>
          <OptionSelect id={`${uid}-list`} className={select} value={String(value.listId)} options={lists.map((list) => ({ value: String(list.id), label: list.title }))} onValueChange={(next) => onChange({ ...value, listId: Number(next), index: 0 })} />
        </div>
        <div className="grid gap-1">
          <label htmlFor={`${uid}-position`} className={label}>
            {t.position}
          </label>
          <OptionSelect id={`${uid}-position`} className={select} value={String(value.index)} options={positions.map((index) => ({ value: String(index), label: index + 1 }))} onValueChange={(next) => onChange({ ...value, index: Number(next) })} />
        </div>
      </div>
    </div>
  );
}
