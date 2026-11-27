import { debounce } from "./debounce";
import type { HistoryMode } from "./url-state";

// Một "lượt tìm" của ô tìm kiếm gắn với URL, không phụ thuộc React (test bằng đồng hồ giả):
// - gõ: ghi sau `delay` ms ngừng tay, một lần cho cả cụm phím;
// - lần ghi đầu của một lượt là push (Back quay về lúc chưa tìm), các lần sau replace (Back không phải lùi từng chữ);
// - Enter ghi ngay; Esc / nút × xoá và ghi ngay; rời ô (blur) kết thúc lượt;
// - URL đổi từ ngoài (Back / Forward, link) thì bỏ lần ghi đang chờ để không ghi đè trạng thái vừa khôi phục.
export type SearchSession = {
  type(value: string): void;
  submit(value: string): void;
  clear(): void;
  end(): void;
  sync(value: string): void;
  dispose(): void;
  committed(): string;
  // Đổi hàm ghi (closure mới mỗi lần render) mà không tạo lại lượt tìm.
  setCommit(commit: (value: string, mode: HistoryMode) => void): void;
};

export function createSearchSession({ initial = "", delay, commit: firstCommit }: { initial?: string; delay: number; commit: (value: string, mode: HistoryMode) => void }): SearchSession {
  let commit = firstCommit;
  let committed = initial;
  let isInBurst = false;
  const emit = (value: string) => {
    if (value.trim() === committed.trim()) return;
    commit(value, isInBurst ? "replace" : "push");
    committed = value;
    isInBurst = true;
  };
  const pending = debounce(emit, delay);
  return {
    type: (value) => pending(value),
    submit(value) {
      pending.cancel();
      emit(value);
      isInBurst = false;
    },
    clear() {
      pending.cancel();
      emit("");
      isInBurst = false;
    },
    end() {
      pending.flush();
      isInBurst = false;
    },
    sync(value) {
      if (value.trim() === committed.trim()) return;
      pending.cancel();
      committed = value;
      isInBurst = false;
    },
    dispose: () => pending.cancel(),
    committed: () => committed,
    setCommit(next) {
      commit = next;
    },
  };
}
