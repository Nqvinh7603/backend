import type { Locale } from "@/lib/i18n";

// Chữ của trang Mô phỏng hệ thống. Để riêng vì chỉ màn này dùng.
const strings = {
  vi: {
    title: "Mô phỏng",
    body: "Mười sáu luồng hay gặp khi phỏng vấn, xếp từ dễ tới khó. Mở một luồng rồi chạy từng bước; tự nói bước sau trước khi bấm Tiếp.",
    all: "Mô phỏng",
    stepCount: (count: number) => `${count} bước`,
    moreSteps: (count: number) => `và ${count} bước nữa`,
    flowOf: (index: number, total: number) => `Luồng ${index}/${total}`,
    open: "Mở mô phỏng",
    watch: "Xem mô phỏng từng bước",
    nextFlow: "Luồng tiếp",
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
    title: "Simulations",
    body: "Sixteen flows that come up in interviews, ordered from easy to hard. Open one and play it step by step; say the next step aloud before you press Next.",
    all: "Simulations",
    stepCount: (count: number) => `${count} steps`,
    moreSteps: (count: number) => `and ${count} more ${count === 1 ? "step" : "steps"}`,
    flowOf: (index: number, total: number) => `Flow ${index} of ${total}`,
    open: "Open the simulation",
    watch: "Watch it step by step",
    nextFlow: "Next flow",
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
