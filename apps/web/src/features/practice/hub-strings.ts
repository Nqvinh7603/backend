import type { Locale } from "@/lib/i18n";
import type { KindAction, KindKey } from "./hub-model";

// Chữ của đầu trang Bài tập: khối "bài tiếp theo" và các thẻ loại bài (features/practice/exercise-hub.tsx).
const strings = {
  vi: {
    kindsLabel: "Loại bài tập",
    kinds: {
      code: { title: "Viết code", lead: "Bài Java và SQL ngắn, chạy và chấm ngay" },
      "review-pr": { title: "Review PR", lead: "Đọc PR do AI viết, tìm lỗi trước khi merge" },
      "incident-labs": { title: "Sự cố production", lead: "Đọc log, metric, sửa lỗi rồi đóng sự cố" },
      "aws-labs": { title: "AWS lab", lead: "AWS CLI và Terraform, chấm trên AWS giả lập" },
      project: { title: "Bài tập MiniWallet", lead: "Mỗi bài luyện một chủ đề trên cùng dự án ví" },
    } satisfies Record<KindKey, { title: string; lead: string }>,
    count: (n: number) => `${n} bài`,
    progress: (done: number, total: number) => `${done}/${total}`,
    progressLabel: (done: number, total: number) => `Đã xong ${done} trên ${total} bài`,
    allDone: "Đã xong hết",
    action: { start: "Bắt đầu", continue: "Làm tiếp", review: "Xem lại", unlock: "Mở bằng Pro" } satisfies Record<KindAction, string>,
    tier: { free: "Miễn phí", pro: "Pro", mixed: (n: number) => `${n} bài miễn phí` },
    loadError: "Chưa tải được",
    hero: {
      label: "Bài tiếp theo",
      started: "Đang làm",
      first: "Bắt đầu từ đây",
      allDone: "Bạn đã làm hết bài hiện có",
      allDoneLead: "Bài mới sẽ hiện ở đây. Trong lúc chờ, thử làm lại một bài khó.",
      overall: (done: number, total: number) => `Đã xong ${done}/${total} bài`,
      guestSave: "Đăng nhập để lưu tiến độ",
      locked: (n: number) => `${n} bài Pro`,
      unlock: "Mở bằng Pro",
      preview: "Xem trước bài",
      summary: (exercises: number, kinds: number) => `${exercises} bài tập, ${kinds} loại bài`,
    },
    // Dải mời Pro dưới các thẻ (khách, thành viên chưa Pro): số bài khoá thật của từng loại.
    strip: {
      units: { code: (n: number) => `${n} bài code`, "review-pr": (n: number) => `${n} bài Review PR`, "incident-labs": (n: number) => `${n} sự cố production`, "aws-labs": (n: number) => `${n} lab AWS`, project: (n: number) => `${n} bài MiniWallet` } satisfies Record<KindKey, (n: number) => string>,
      and: " và ",
      offer: (list: string) => `Mở ${list} với Pro`,
      from: "từ",
      price: (k: string, days: number) => `${k}/${days} ngày`,
      cta: "Xem gói Pro",
      pro: (n: number) => `Bạn đang có Pro: mở toàn bộ ${n} bài`,
      open: (n: number) => `Cả ${n} bài đều đang mở cho bạn`,
    },
    tracks: { java: "Java", sql: "SQL", lab: "MiniWallet", "review-pr": "Review PR", "incident-labs": "Sự cố", "aws-labs": "AWS" } as Record<string, string>,
    minutes: (n: number) => `${n} phút`,
    grading: "Cách chấm bài",
    visual: {
      run: "$ java Main.java",
      tests: "Test ẩn  8/8 qua",
      alert: "p99 2.4s > 800ms trong 5 phút",
    },
  },
  en: {
    kindsLabel: "Exercise type",
    kinds: {
      code: { title: "Write code", lead: "Short Java and SQL exercises, run and graded right away" },
      "review-pr": { title: "Review PR", lead: "Read a PR an AI wrote, find the bugs before merge" },
      "incident-labs": { title: "Incident labs", lead: "Read logs and metrics, fix the bug, close the incident" },
      "aws-labs": { title: "AWS lab", lead: "AWS CLI and Terraform, graded on an AWS emulator" },
      project: { title: "MiniWallet labs", lead: "One topic per lab, on the same wallet project" },
    } satisfies Record<KindKey, { title: string; lead: string }>,
    count: (n: number) => `${n} exercises`,
    progress: (done: number, total: number) => `${done}/${total}`,
    progressLabel: (done: number, total: number) => `${done} of ${total} done`,
    allDone: "All done",
    action: { start: "Start", continue: "Continue", review: "Review", unlock: "Unlock with Pro" } satisfies Record<KindAction, string>,
    tier: { free: "Free", pro: "Pro", mixed: (n: number) => `${n} free` },
    loadError: "Could not load",
    hero: {
      label: "Up next",
      started: "In progress",
      first: "Start here",
      allDone: "You've done every exercise there is",
      allDoneLead: "New ones will show up here. Meanwhile, try a hard one again.",
      overall: (done: number, total: number) => `${done}/${total} done`,
      guestSave: "Log in to save your progress",
      locked: (n: number) => `${n} Pro exercises`,
      unlock: "Unlock with Pro",
      preview: "Exercise preview",
      summary: (exercises: number, kinds: number) => `${exercises} exercises, ${kinds} types`,
    },
    strip: {
      units: { code: (n: number) => `${n} code exercises`, "review-pr": (n: number) => `${n} Review PR exercises`, "incident-labs": (n: number) => `${n} production incidents`, "aws-labs": (n: number) => `${n} AWS labs`, project: (n: number) => `${n} MiniWallet labs` } satisfies Record<KindKey, (n: number) => string>,
      and: " and ",
      offer: (list: string) => `Unlock ${list} with Pro`,
      from: "from",
      price: (k: string, days: number) => `${k} VND/${days} days`,
      cta: "See Pro plans",
      pro: (n: number) => `You have Pro: all ${n} exercises are open`,
      open: (n: number) => `All ${n} exercises are open to you`,
    },
    tracks: { java: "Java", sql: "SQL", lab: "MiniWallet", "review-pr": "Review PR", "incident-labs": "Incident", "aws-labs": "AWS" } as Record<string, string>,
    minutes: (n: number) => `${n} min`,
    grading: "How grading works",
    visual: {
      run: "$ java Main.java",
      tests: "Hidden tests  8/8 passed",
      alert: "p99 2.4s > 800ms for 5 min",
    },
  },
};

export type HubStrings = (typeof strings)["vi"];

export function hubStrings(locale: Locale): HubStrings {
  return strings[locale];
}
