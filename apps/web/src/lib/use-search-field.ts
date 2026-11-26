"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import { SEARCH_DEBOUNCE_MS } from "./debounce";
import { createSearchSession, type SearchSession } from "./search-session";
import type { HistoryMode } from "./url-state";

// Ô tìm kiếm có chữ riêng (gõ không giật) và giá trị đã "chốt" (URL / bộ lọc), xem search-session.ts.
// `value`: giá trị đang chốt từ ngoài (thường là ?q= trên URL). `onCommit`: ghi giá trị mới (mode push / replace).
// Trả về props cho <SearchInput> và `text` (chữ đang gõ, để hiện ngay nút ×).
export function useSearchField(value: string, onCommit: (value: string, mode: HistoryMode) => void, delay = SEARCH_DEBOUNCE_MS) {
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  const [session] = useState<SearchSession>(() => createSearchSession({ initial: value, delay, commit: onCommit }));

  useEffect(() => session.setCommit(onCommit));
  useEffect(() => () => session.dispose(), [session]);
  // URL đổi từ ngoài (Back / Forward): ô tìm hiện lại đúng chữ của trạng thái đó.
  useEffect(() => session.sync(value), [session, value]);
  if (value !== seen) {
    setSeen(value);
    // Giá trị do chính ô này vừa chốt thì giữ nguyên chữ đang gõ (có thể đã gõ thêm trong lúc URL cập nhật).
    if (value.trim() !== session.committed().trim()) setText(value);
  }

  return {
    text,
    inputProps: {
      value: text,
      onValueChange(next: string) {
        setText(next);
        session.type(next);
      },
      onClear() {
        setText("");
        session.clear();
      },
      onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
        if (event.key === "Enter") {
          event.preventDefault();
          session.submit(text);
        } else if (event.key === "Escape" && text) {
          // Esc lần một xoá chữ; ô đã trống thì để Esc đi tiếp (đóng hộp thoại…).
          event.preventDefault();
          event.stopPropagation();
          setText("");
          session.clear();
        }
      },
      onBlur: () => session.end(),
    },
  };
}
