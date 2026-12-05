"use client";

import { Check } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/features/api/client";
import { cn } from "@/lib/utils";
import { softLabel, solidLabel, swatchStyle } from "./colors";
import type { BoardStrings } from "./strings";

// Mảnh giao diện dùng chung của bảng: ô màu, xác nhận ngay tại chỗ (không window.confirm), sửa chữ tại chỗ, báo lỗi.

export function errorText(error: unknown, t: BoardStrings): string {
  if (error instanceof ApiError) {
    if (error.code === "limit_reached") return error.message || t.errors.limit;
    if (error.code === "invalid_input") return error.message || t.errors.invalid;
    if (error.code === "payload_too_large") return t.errors.tooLarge;
    if (error.status === 404) return t.errors.notFound;
  }
  return t.errors.generic;
}

export function failToast(error: unknown, t: BoardStrings) {
  toast.error(errorText(error, t));
}

export function Swatches({ colors, value, onChange, label }: { colors: readonly string[]; value: string | null; onChange: (color: string) => void; kind: "board" | "label"; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-5 gap-1.5">
      {colors.map((color) => {
        const selected = value === color;
        const style = { ...swatchStyle(color), color: "var(--foreground)" };
        return (
          <button key={color} type="button" role="radio" aria-checked={selected} aria-label={color} onClick={() => onChange(color)} className={cn("flex h-8 items-center justify-center rounded-[6px] outline-none focus-visible:ring-3 focus-visible:ring-ring/50", selected && "ring-2 ring-foreground ring-offset-2 ring-offset-popover")} style={style}>
            {selected && <Check className="size-4" />}
          </button>
        );
      })}
    </div>
  );
}

// Nút xoá hai bước: bấm lần đầu hiện câu hỏi và nút xác nhận ngay tại chỗ.
export function InlineConfirm({ label, question, confirmLabel, cancelLabel, onConfirm, className, size = "sm" }: { label: ReactNode; question: string; confirmLabel: string; cancelLabel: string; onConfirm: () => void; className?: string; size?: "sm" | "xs" }) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <Button type="button" variant="destructive" size={size} className={className} onClick={() => setAsking(true)}>
        {label}
      </Button>
    );
  return (
    <div role="alert" className={cn("grid gap-2 border border-destructive/40 bg-destructive/5 p-2 text-ui", className)}>
      <p className="text-foreground">{question}</p>
      <div className="flex gap-2">
        <Button type="button" variant="destructive" size="sm" className="bg-destructive text-white hover:bg-destructive/90" autoFocus onClick={() => { setAsking(false); onConfirm(); }}>
          {confirmLabel}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setAsking(false)}>
          {cancelLabel}
        </Button>
      </div>
    </div>
  );
}

// Chữ bấm vào thành ô nhập: Enter lưu, Esc huỷ, rời ô cũng lưu (như Trello).
export function InlineText({ value, onSave, max, className, inputClassName, label, multiline = false }: { value: string; onSave: (value: string) => void; max: number; className?: string; inputClassName?: string; label: string; multiline?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const ref = useRef<HTMLTextAreaElement & HTMLInputElement>(null);
  useEffect(() => {
    if (editing) {
      ref.current?.focus();
      ref.current?.select();
    }
  }, [editing]);
  const commit = () => {
    setEditing(false);
    const next = draft.trim();
    if (next && next !== value) onSave(next);
    else setDraft(value);
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      commit();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setDraft(value);
      setEditing(false);
    }
  };
  if (!editing)
    return (
      <button type="button" className={cn("min-w-0 cursor-text text-left", className)} aria-label={label} onClick={() => { setDraft(value); setEditing(true); }}>
        {value}
      </button>
    );
  return multiline ? (
    <textarea ref={ref} aria-label={label} value={draft} maxLength={max} rows={2} onChange={(event) => setDraft(event.target.value)} onBlur={commit} onKeyDown={onKey} className={cn("w-full resize-none border border-ring bg-background px-2 py-1 text-foreground outline-none", inputClassName)} />
  ) : (
    <input ref={ref} aria-label={label} value={draft} maxLength={max} onChange={(event) => setDraft(event.target.value)} onBlur={commit} onKeyDown={onKey} className={cn("w-full min-w-0 border border-ring bg-background px-2 py-1 text-foreground outline-none", inputClassName)} />
  );
}

export function LabelChip({ name, color, expanded, className }: { name: string; color: string; expanded: boolean; className?: string }) {
  return (
    <span title={name || undefined} className={cn("inline-flex max-w-full items-center truncate rounded-full", expanded ? "h-5 min-w-10 px-2 text-tag" : "h-2 w-10", className)} style={expanded ? softLabel(color) : solidLabel(color)}>
      {expanded ? name : <span className="sr-only">{name}</span>}
    </span>
  );
}
