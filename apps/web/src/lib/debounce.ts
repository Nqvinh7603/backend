// Debounce thuần (không React): gọi `fn` một lần sau khi ngừng gọi `delay` ms. flush() chạy ngay lần đang chờ (Enter),
// cancel() bỏ lần đang chờ (Esc, unmount). Tách khỏi hook để test được bằng đồng hồ giả.
export type Debounced<A extends unknown[]> = ((...args: A) => void) & { flush(): void; cancel(): void; isPending(): boolean };

// ~200–250 ms: đủ để gõ liền một từ chỉ chạy lọc một lần, vẫn thấy "tức thì" khi dừng tay (polish-checklist.md, mục 1).
export const SEARCH_DEBOUNCE_MS = 220;

export function debounce<A extends unknown[]>(fn: (...args: A) => void, delay: number): Debounced<A> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastArgs: A | null = null;
  const run = () => {
    timer = null;
    const args = lastArgs;
    lastArgs = null;
    if (args) fn(...args);
  };
  const debounced = ((...args: A) => {
    lastArgs = args;
    if (timer) clearTimeout(timer);
    timer = setTimeout(run, delay);
  }) as Debounced<A>;
  debounced.flush = () => {
    if (!timer) return;
    clearTimeout(timer);
    run();
  };
  debounced.cancel = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    lastArgs = null;
  };
  debounced.isPending = () => timer !== null;
  return debounced;
}
