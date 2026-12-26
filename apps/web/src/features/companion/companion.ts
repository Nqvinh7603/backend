// Otto, bạn đồng hành nổi góc phải dưới (12/12/2026), và hộp "Góp ý & báo lỗi". Phần thuần, có test: trang nào ẩn Otto, lựa
// chọn "Ẩn Otto" của trình duyệt, lời chào theo giờ, mẹo trong ngày, lối tắt theo tính năng đã ra mắt cho người xem.
import { localePath, type Locale } from "@/lib/i18n";

// Không che nút chính và không làm phiền khi đang tập trung: khu quản trị, trang mua / thanh toán, phòng thi Kiểm tra trình độ,
// Phỏng vấn thử (cả bản AI), trò chơi Ca trực đêm Noel và Năm 2026 (hai nút trả lời nằm sát đáy). Màn làm bài code, trình đọc câu hỏi và bảng kanban tự ẩn bằng CSS (globals.css, .companion).
export const HIDDEN_PREFIXES = ["/admin", "/pro", "/me/pro", "/courses", "/level-test/exam", "/level-test/q", "/interview/mock", "/interview/ai", "/night-shift", "/nam-2026", "/share/nam-2026", "/login", "/signup", "/invite", "/forgot-password", "/reset-password", "/unsubscribe"] as const;

// path đã bỏ /en (stripLocale).
export function isHiddenRoute(path: string): boolean {
  const clean = path.replace(/\/+$/, "") || "/";
  return HIDDEN_PREFIXES.some((prefix) => clean === prefix || clean.startsWith(`${prefix}/`));
}

export const HIDDEN_KEY = "companion-hidden";
export const ENTERED_KEY = "companion-entered";

type Storage = Pick<globalThis.Storage, "getItem" | "setItem" | "removeItem">;

// Lưu trữ bị chặn (chế độ riêng tư, cài đặt trình duyệt): coi như chưa ẩn; lựa chọn chỉ sống trong trang.
export function readHidden(storage: Storage | undefined): boolean {
  try {
    return storage?.getItem(HIDDEN_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeHidden(storage: Storage | undefined, hidden: boolean) {
  try {
    if (hidden) storage?.setItem(HIDDEN_KEY, "1");
    else storage?.removeItem(HIDDEN_KEY);
  } catch {
    // Trình duyệt chặn lưu trữ.
  }
}

// --- Otto "sống" (13/12/2026): lời nhắc một lần mỗi phiên, chấm báo thử thách mới -------------------------------------

export const NUDGE_KEY = "companion-nudged";
export const CHALLENGE_SEEN_KEY = "companion-challenge-seen";
// Người xem đứng yên bao lâu trên một trang thì Otto lên tiếng (một lần mỗi phiên).
export const NUDGE_IDLE_MS = 20_000;

// Còn được nhắc trong phiên này không; lưu trữ bị chặn thì không nhắc (tránh nhắc lại mỗi trang).
export function canNudge(storage: Storage | undefined): boolean {
  try {
    return storage !== undefined && storage.getItem(NUDGE_KEY) !== "1";
  } catch {
    return false;
  }
}

export function markNudged(storage: Storage | undefined) {
  try {
    storage?.setItem(NUDGE_KEY, "1");
  } catch {
    // Trình duyệt chặn lưu trữ.
  }
}

// Trang câu hỏi có khung "Thử AI chấm câu này" đang chờ (13/12/2026): Otto gợi ý thử AI chấm, một lần mỗi phiên, kể cả khi
// lời nhắc chung đã dùng ở trang khác (khoá riêng). Gợi ý này đi trước lời nhắc chung.
export const AI_NUDGE_KEY = "companion-ai-nudged";

export type NudgeKind = "ai" | "generic";

export function pickNudge(storage: Storage | undefined, aiCardReady: boolean): NudgeKind | null {
  if (storage === undefined) return null;
  try {
    if (aiCardReady && storage.getItem(AI_NUDGE_KEY) !== "1") return "ai";
  } catch {
    return null;
  }
  return canNudge(storage) ? "generic" : null;
}

export function markAiNudged(storage: Storage | undefined) {
  try {
    storage?.setItem(AI_NUDGE_KEY, "1");
    storage?.setItem(NUDGE_KEY, "1");
  } catch {
    // Trình duyệt chặn lưu trữ.
  }
}

// Câu nhắc: hai câu cố định, thêm tên thử thách hôm nay khi có; pick ∈ [0, 1) (Math.random gọi trong effect, không trong render).
export function nudgeLine(lines: readonly string[], challengeLine: string | undefined, pick: number): string {
  const all = challengeLine ? [...lines, challengeLine] : [...lines];
  return all[Math.min(all.length - 1, Math.floor(pick * all.length))];
}

// Chấm trên Otto: thử thách của ngày `day` chưa được xem (mở bảng của Otto là đã xem).
export function hasNewChallenge(day: string | undefined, storage: Storage | undefined): boolean {
  if (!day) return false;
  try {
    return storage?.getItem(CHALLENGE_SEEN_KEY) !== day;
  } catch {
    return false;
  }
}

export function markChallengeSeen(day: string | undefined, storage: Storage | undefined) {
  if (!day) return;
  try {
    storage?.setItem(CHALLENGE_SEEN_KEY, day);
  } catch {
    // Trình duyệt chặn lưu trữ.
  }
}

// Khoảng ngẫu nhiên cho nháy mắt / giật tai (ms); rand ∈ [0, 1).
export function between(min: number, max: number, rand: number) {
  return Math.round(min + (max - min) * rand);
}

// Otto hiện ra nhẹ một lần mỗi phiên (sessionStorage); lần sau trong phiên đứng yên.
export function shouldAnimateEntrance(storage: Storage | undefined): boolean {
  try {
    if (storage?.getItem(ENTERED_KEY) === "1") return false;
    storage?.setItem(ENTERED_KEY, "1");
    return true;
  } catch {
    return false;
  }
}

export type DayPart = "morning" | "noon" | "afternoon" | "evening" | "night";

export function dayPart(hour: number): DayPart {
  if (hour >= 5 && hour < 11) return "morning";
  if (hour >= 11 && hour < 13) return "noon";
  if (hour >= 13 && hour < 18) return "afternoon";
  if (hour >= 18 && hour < 23) return "evening";
  return "night";
}

// Số ngày lịch (theo giờ máy người xem) kể từ 1970: cùng một ngày thì cùng một mẹo, sang ngày mới đổi mẹo.
export function dayNumber(date: Date): number {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
}

export function pickDaily<T>(items: readonly T[], date: Date): T {
  return items[((dayNumber(date) % items.length) + items.length) % items.length];
}

// Tính năng chưa ra mắt hẳn: cờ của phiên (/api/me) hoặc menu API (đã lọc theo người xem).
export type Launch = { menuKeys: ReadonlySet<string> | null; features?: Partial<Record<"levelTest" | "notebook" | "aiInterview", boolean>> };

export type ActionKey = "levelTest" | "plan" | "aiInterview" | "notebook";
export type CompanionAction = { key: ActionKey; href: string };

// Đường dẫn Phỏng vấn thử bản AI: bật cờ ai_interview (client: aiInterview) mới hiện lối này.
export const AI_INTERVIEW_PATH = "/interview/mock/";

function isLaunched(launch: Launch, menuKey: string, feature: "levelTest" | "notebook") {
  // Menu API đã lọc theo phiên (cả khách); chưa có / lỗi thì dựa vào cờ của phiên.
  if (launch.menuKeys) return launch.menuKeys.has(menuKey);
  return launch.features?.[feature] === true;
}

// Tối đa bốn lối tắt, theo thứ tự: Kiểm tra trình độ, Lộ trình ôn, Phỏng vấn thử AI, Sổ tay. Lộ trình ôn: thành viên mở
// lịch ôn cấp tốc /me/plan/, khách mở Lộ trình /roadmap/. "Góp ý & báo lỗi" luôn có, nằm riêng dưới cùng.
export function companionActions(locale: Locale, launch: Launch, isMember: boolean): CompanionAction[] {
  const actions: CompanionAction[] = [];
  if (isLaunched(launch, "level-test", "levelTest")) actions.push({ key: "levelTest", href: localePath(locale, "/level-test/") });
  actions.push({ key: "plan", href: localePath(locale, isMember ? "/me/plan/" : "/roadmap/") });
  if (launch.features?.aiInterview === true) actions.push({ key: "aiInterview", href: localePath(locale, AI_INTERVIEW_PATH) });
  if (isLaunched(launch, "notebook", "notebook")) actions.push({ key: "notebook", href: localePath(locale, "/notebooks/") });
  return actions.slice(0, 4);
}

// Bấm Otto (13/12/2026): có "Hỏi Otto" thì mở thẳng khung chat (điện thoại: tấm che toàn màn hình), chưa có thì bảng lối tắt cũ.
export type OpenTarget = "chat" | "sheet" | "panel";

export function openTarget(canChat: boolean, isSmall: boolean): OpenTarget {
  if (!canChat) return "panel";
  return isSmall ? "sheet" : "chat";
}
