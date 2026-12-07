// Phát hiện "người đọc thật sự đọc" cho các beacon lượt đọc (bài viết, câu hỏi): ở lại ~10 giây lúc tab đang hiện,
// hoặc (tuỳ chọn) cuộn xuống quá scrollPx. Gọi onRead đúng một lần rồi tự gỡ. Chạy sau khi trang mở thật (useEffect),
// nên prefetch không tính; trình duyệt tự động (navigator.webdriver) thì không bao giờ gọi.
// Nhận môi trường qua tham số (không đụng window trực tiếp) để test được ngoài trình duyệt.
export const READ_DWELL_MS = 10_000;

type Listener = () => void;
export type ReadDwellEnv = {
  document: { visibilityState: string; addEventListener(type: "visibilitychange", fn: Listener): void; removeEventListener(type: "visibilitychange", fn: Listener): void };
  window: { scrollY: number; addEventListener(type: "scroll", fn: Listener, options?: AddEventListenerOptions): void; removeEventListener(type: "scroll", fn: Listener): void };
  webdriver?: boolean;
};

export function watchReadDwell(env: ReadDwellEnv, onRead: () => void, options: { dwellMs?: number; scrollPx?: number } = {}): () => void {
  if (env.webdriver) return () => undefined;
  const dwellMs = options.dwellMs ?? READ_DWELL_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let done = false;
  const cleanup = () => {
    clearTimeout(timer);
    if (options.scrollPx !== undefined) env.window.removeEventListener("scroll", onScroll);
    env.document.removeEventListener("visibilitychange", startTimer);
  };
  const fire = () => {
    if (done) return;
    done = true;
    cleanup();
    onRead();
  };
  // Tab ẩn thì dừng đếm; hiện lại thì đếm lại từ đầu (phải thấy liên tục đủ dwellMs).
  function startTimer() {
    clearTimeout(timer);
    if (env.document.visibilityState === "visible") timer = setTimeout(fire, dwellMs);
  }
  function onScroll() {
    if (options.scrollPx !== undefined && env.window.scrollY > options.scrollPx) fire();
  }
  startTimer();
  if (options.scrollPx !== undefined) env.window.addEventListener("scroll", onScroll, { passive: true });
  env.document.addEventListener("visibilitychange", startTimer);
  return cleanup;
}

// Môi trường thật của trình duyệt (chỉ gọi trong useEffect).
export function browserReadDwellEnv(): ReadDwellEnv {
  return { document, window, webdriver: navigator.webdriver };
}
