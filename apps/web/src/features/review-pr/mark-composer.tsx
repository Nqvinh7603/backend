"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { CategorySwatch } from "./parts";
import { categoryForKey, revealVertically } from "./review-model";
import type { ReviewStrings } from "./strings";
import { MAX_NOTE, REVIEW_CATEGORIES, type ReviewCategory } from "./types";

export type ComposerDraft = { file: string; from: number; to: number; category: ReviewCategory | null; note: string; editingId?: string };

type Props = {
  draft: ComposerDraft;
  t: ReviewStrings;
  // Bottom sheet tự có tiêu đề (SheetTitle): khi đó ẩn tiêu đề trong form.
  showTitle?: boolean;
  onSave: (draft: ComposerDraft & { category: ReviewCategory }) => void;
  onCancel: () => void;
};

// Ô nhận xét như review comment của GitHub: chọn một trong năm loại (radio group, phím 1–5; Nit là góp ý nhỏ), ghi chú tuỳ chọn,
// Enter để lưu (Shift + Enter xuống dòng trong ghi chú), Esc để huỷ. Mở ra là focus vào loại lỗi.
export function MarkComposer({ draft, t, showTitle = true, onSave, onCancel }: Props) {
  const [category, setCategory] = useState<ReviewCategory | null>(draft.category);
  const [note, setNote] = useState(draft.note);
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  const fileName = draft.file.split("/").pop() ?? draft.file;

  useEffect(() => {
    const checked = form.current?.querySelector<HTMLInputElement>("input[type=radio]:checked") ?? form.current?.querySelector<HTMLInputElement>("input[type=radio]");
    checked?.focus({ preventScroll: true });
    // Trong bottom sheet form đã nằm cố định trên màn: không cuộn trang phía sau.
    if (showTitle) revealVertically(form.current, { smooth: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ chạy lúc mở
  }, []);

  function save() {
    if (category) onSave({ ...draft, category, note: note.slice(0, MAX_NOTE) });
  }

  function onKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    const isTyping = event.target instanceof HTMLTextAreaElement;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
      return;
    }
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      save();
      return;
    }
    if (!isTyping && !event.metaKey && !event.ctrlKey && !event.altKey) {
      const picked = categoryForKey(event.key, REVIEW_CATEGORIES);
      if (picked) {
        event.preventDefault();
        setCategory(picked);
        form.current?.querySelector<HTMLInputElement>(`input[value=${picked}]`)?.focus({ preventScroll: true });
      }
    }
    // j / k không được đi dòng khi đang ở trong ô nhận xét.
    event.stopPropagation();
  }

  return (
    <form
      ref={form}
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
      onKeyDown={onKeyDown}
      className="@container space-y-3 bg-card px-3 py-3"
      aria-label={t.composerTitle(fileName, t.lineRange(draft.from, draft.to))}
    >
      {showTitle && <p className="text-ui font-semibold text-foreground">{t.composerTitle(fileName, t.lineRange(draft.from, draft.to))}</p>}
      <fieldset>
        <legend className="mb-2 text-label text-muted-foreground">{t.categoryLabel}</legend>
        <div className="grid grid-cols-2 gap-2 @min-[34rem]:grid-cols-3 @min-[48rem]:grid-cols-5">
          {REVIEW_CATEGORIES.map((value, index) => (
            <label
              key={value}
              className={cn(
                "flex min-h-14 cursor-pointer items-start gap-2 border px-2.5 py-2 transition-colors duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring motion-reduce:transition-none",
                category === value ? "border-primary bg-diff-selected" : "border-border hover:bg-item-hover",
              )}
            >
              <input type="radio" name={`${id}-category`} value={value} checked={category === value} onChange={() => setCategory(value)} className="sr-only" />
              <kbd className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border border-border-strong bg-background font-mono text-meta text-muted-foreground" aria-hidden="true">
                {index + 1}
              </kbd>
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-ui font-semibold text-foreground">
                  <CategorySwatch category={value} />
                  {t.categories[value]}
                </span>
                <span className="mt-0.5 block text-meta text-muted-foreground">{t.categoryHints[value]}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor={`${id}-note`} className="mb-1.5 block text-label text-muted-foreground">
          {t.noteLabel}
        </label>
        <Textarea id={`${id}-note`} value={note} onChange={(event) => setNote(event.target.value)} maxLength={MAX_NOTE} rows={2} placeholder={t.notePlaceholder} className="min-h-16 bg-card text-base md:text-ui" />
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          {t.cancel}
        </Button>
        <Button type="submit" disabled={!category}>
          {draft.editingId ? t.saveComment : t.addComment}
        </Button>
      </div>
    </form>
  );
}
