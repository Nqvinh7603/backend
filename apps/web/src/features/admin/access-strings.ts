import type { Audience } from "@/features/access/audience";
import type { Locale } from "@/lib/i18n";

// Chữ của khu Phân quyền (/admin/access): tên nhóm người xem, tên tính năng, hai bảng Tính năng và Menu.
type FlagText = { name: string; description: string; launchNote?: string };

const strings = {
  vi: {
    audiences: {
      OFF: "Tắt (không ai)",
      OWNER: "Chỉ chủ site",
      STAFF: "Quản trị",
      MAX: "Pro Max",
      PRO: "Pro (gồm Max)",
      MEMBER: "Thành viên đã đăng nhập",
      EVERYONE: "Mọi người, cả khách",
    } satisfies Record<Audience, string>,
    flags: {
      review_pr: { name: "Review PR do AI viết", description: "Bài tập đọc một PR có lỗi cài sẵn và chấm nhận xét." },
      level_test: { name: "Kiểm tra trình độ", description: "Bài kiểm tra Java backend 20 câu, bảng xếp hạng tuần." },
      incident_labs: { name: "Sự cố production", description: "Trực on-call cho sự cố production giả lập." },
      ai_interview: { name: "Phỏng vấn thử với AI chấm", description: "Gõ câu trả lời, Claude chấm theo đáp án SteelReed (tốn tiền API; cần ANTHROPIC_API_KEY)." },
      quiz_duel: { name: "Đấu nhanh 1v1", description: "Hai thành viên thi 5 câu trắc nghiệm theo thời gian thực qua link mời hoặc ghép cặp." },
      aws_labs: { name: "AWS lab", description: "Bài AWS CLI / Terraform chạy trên AWS giả lập (aws-emulator), chấm theo trạng thái; bài 1 miễn phí, còn lại Pro." },
      pet_garden: { name: "Vườn linh thú", description: "Nuôi linh thú bằng thẻ ôn đúng hạn: trang /me/garden/ và con vật chạy quanh trang." },
      ask_otto: { name: "Hỏi Otto", description: "Chat nhỏ trong bảng Otto, trả lời ngắn chỉ từ nội dung SteelReed (Claude Haiku; tốn tiền API, chung ngân sách AI)." },
      notebook: { name: "Sổ tay", description: "Lý thuyết 5 phút trước câu phỏng vấn, bán lẻ từng cuốn (không thuộc Pro / Max)." },
      course: { name: "Khoá học ví điện tử", description: "Trang khoá học, chương và mã nguồn; mua lẻ hoặc mở theo Max 3 / 12 tháng." },
      pro_max: { name: "Gói Pro Max", description: "Bảng giá, thanh toán và tính năng chỉ có ở Max.", launchNote: "Lần ra mắt đầu tiên mở ưu đãi ra mắt 7 ngày (mã MAXLAUNCH)." },
    } as Record<string, FlagText>,
    columns: { feature: "Tính năng", status: "Trạng thái", audience: "Ai thấy", updated: "Cập nhật" },
    launched: "Đã ra mắt",
    notLaunched: "Chưa ra mắt",
    pinned: (env: string) => `Đang ghim bởi ${env}=true trên máy chủ. Gỡ biến này để chỉnh ở đây.`,
    updatedBy: (email: string) => `bởi ${email}`,
    saved: "Đã lưu. Có hiệu lực từ lượt tải trang kế tiếp.",
    launchTitle: (name: string) => `Ra mắt ${name}?`,
    launchBody: (name: string, audience: string) => `Nhóm “${audience}” sẽ thấy ${name} từ lượt tải trang kế tiếp: menu, trang và API mở cùng lúc. Thu hẹp lại lúc nào cũng được.`,
    launchButton: "Ra mắt",
    note: "Ghi chú (tuỳ chọn, vào nhật ký)",
    empty: "Chưa có tính năng nào chờ ra mắt.",
    menu: {
      groups: { main: "Nhóm chính", mine: "Của tôi" },
      groupsHint: "Nhóm Quản trị không nằm ở đây: nó đi theo quyền của từng người, để không ai ẩn được lối vào trang này.",
      columns: { order: "Thứ tự", item: "Mục", visible: "Hiện", badge: "Nhãn", audience: "Ai thấy" },
      up: (label: string) => `Đưa ${label} lên`,
      down: (label: string) => `Đưa ${label} xuống`,
      show: (label: string) => `Hiện ${label} trên menu`,
      badge: (label: string) => `Nhãn của ${label}`,
      audience: (label: string) => `Ai thấy ${label}`,
      noBadge: "Không",
      needsFlag: (name: string) => `Chỉ hiện khi bật: ${name}`,
      needsPermission: (key: string) => `Cần quyền ${key}`,
    },
  },
  en: {
    audiences: {
      OFF: "Off (nobody)",
      OWNER: "Owner only",
      STAFF: "Staff",
      MAX: "Pro Max",
      PRO: "Pro (incl. Max)",
      MEMBER: "Signed-in members",
      EVERYONE: "Everyone, guests too",
    } satisfies Record<Audience, string>,
    flags: {
      review_pr: { name: "Review an AI-written PR", description: "Read a PR with planted bugs and get your review graded." },
      level_test: { name: "Level test", description: "The 20-question Java backend test and its weekly board." },
      incident_labs: { name: "Incident labs", description: "On call for a simulated production incident." },
      ai_interview: { name: "AI-graded mock interview", description: "Type an answer, Claude grades it against SteelReed's answer (paid API; needs ANTHROPIC_API_KEY)." },
      quiz_duel: { name: "Quiz duel 1v1", description: "Two members race through 5 quiz questions in real time, by invite link or quick match." },
      aws_labs: { name: "AWS lab", description: "AWS CLI / Terraform tasks run on an AWS emulator (aws-emulator), graded by state; lab 1 free, the rest Pro." },
      pet_garden: { name: "Pet garden", description: "A pet fed by cards reviewed on time: the /me/garden/ page and the pet that roams the site." },
      ask_otto: { name: "Ask Otto", description: "A small chat in Otto's panel answering only from SteelReed content (Claude Haiku; paid API, shares the AI budget)." },
      notebook: { name: "Notebook", description: "Five-minute theory before interview questions, sold one by one (not in Pro / Max)." },
      course: { name: "E-wallet course", description: "Course page, chapters and code; sold on its own or open with Max 3 / 12 months." },
      pro_max: { name: "Pro Max plans", description: "Prices, checkout and the Max-only features.", launchNote: "The first launch opens the 7-day launch offer (code MAXLAUNCH)." },
    } as Record<string, FlagText>,
    columns: { feature: "Feature", status: "Status", audience: "Who sees it", updated: "Updated" },
    launched: "Launched",
    notLaunched: "Not launched",
    pinned: (env: string) => `Pinned by ${env}=true on the server. Remove it to manage the flag here.`,
    updatedBy: (email: string) => `by ${email}`,
    saved: "Saved. Applies from the next page load.",
    launchTitle: (name: string) => `Launch ${name}?`,
    launchBody: (name: string, audience: string) => `“${audience}” will see ${name} from the next page load: menu, pages and API open together. You can narrow it again any time.`,
    launchButton: "Launch",
    note: "Note (optional, goes to the log)",
    empty: "No feature is waiting for launch.",
    menu: {
      groups: { main: "Main group", mine: "Mine" },
      groupsHint: "The Admin group is not here: it follows each person's permissions, so nobody can hide the way back to this page.",
      columns: { order: "Order", item: "Item", visible: "Shown", badge: "Badge", audience: "Who sees it" },
      up: (label: string) => `Move ${label} up`,
      down: (label: string) => `Move ${label} down`,
      show: (label: string) => `Show ${label} in the menu`,
      badge: (label: string) => `Badge of ${label}`,
      audience: (label: string) => `Who sees ${label}`,
      noBadge: "None",
      needsFlag: (name: string) => `Only while on: ${name}`,
      needsPermission: (key: string) => `Needs ${key}`,
    },
  },
};

export type AccessStrings = (typeof strings)["vi"];

export function accessStrings(locale: Locale): AccessStrings {
  return strings[locale];
}

export function flagText(text: AccessStrings, key: string): FlagText {
  return text.flags[key] ?? { name: key, description: "" };
}
