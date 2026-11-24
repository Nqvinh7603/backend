import type { Locale } from "@/lib/i18n";

// Chữ của trang Mô phỏng hệ thống. Để riêng vì chỉ màn này dùng.
const strings = {
  vi: {
    title: "Mô phỏng hệ thống",
    body: "Mười hai luồng hay gặp khi phỏng vấn, chạy từng bước. Bấm Tiếp hoặc phím mũi tên; tự nói trước bước sau rồi mới bấm.",
    pick: "Chọn luồng",
    step: (current: number, total: number) => `Bước ${current}/${total}`,
    prev: "Bước trước",
    next: "Tiếp",
    play: "Tự chạy",
    pause: "Dừng",
    restart: "Chạy lại",
    steps: "Các bước",
    log: "Nhật ký request",
    logEmpty: "Đang chờ bước đầu tiên…",
    local: "xử lý tại chỗ",
    takeaway: "Điểm phỏng vấn",
    readPost: "Đọc bài đầy đủ",
    legendOk: "thành công",
    legendFail: "lỗi hoặc bị từ chối",
    legendAsync: "bất đồng bộ",
    keys: "Phím ← → để lùi, tiến",
    level: { mid: "Mid", senior: "Senior" },
  },
  en: {
    title: "System simulations",
    body: "Twelve flows that come up in interviews, played step by step. Press Next or an arrow key, and say the next step aloud before you press.",
    pick: "Pick a flow",
    step: (current: number, total: number) => `Step ${current}/${total}`,
    prev: "Previous step",
    next: "Next",
    play: "Play",
    pause: "Pause",
    restart: "Restart",
    steps: "Steps",
    log: "Request log",
    logEmpty: "Waiting for the first step…",
    local: "handled locally",
    takeaway: "Interview point",
    readPost: "Read the full post",
    legendOk: "success",
    legendFail: "failure or rejection",
    legendAsync: "asynchronous",
    keys: "Use ← → to step back and forth",
    level: { mid: "Mid", senior: "Senior" },
  },
};

export function simulationStrings(locale: Locale) {
  return strings[locale];
}

export type SimulationStrings = ReturnType<typeof simulationStrings>;
