import { LIMITS, type StackItem } from "./document";
import { techById, techRank } from "./techs";

// Chuyển stack từ bản thử của khách (/projects/try/) sang "Thêm dự án" sau khi đăng ký (07/12/2026).
// Chỉ mang mã công nghệ (+ phiên bản đọc được) và tên dự án, không bao giờ mang nội dung file; không đi qua URL.
// Ghi vào sessionStorage (cùng tab, sống qua vòng đăng nhập Google) và localStorage (đăng ký bằng mật khẩu mở link xác
// nhận ở tab mới). Hết hạn sau 24 giờ, đọc một lần rồi xoá ở cả hai nơi.

export const DRAFT_KEY = "sr_dossier_draft";
export const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;
// Tham số trên /me/projects/new/ báo "đến từ bản thử": chỉ là cờ, stack vẫn nằm trong storage.
export const FROM_TRY = "try";

export type Draft = { stack: StackItem[]; name: string };
type Stored = Draft & { v: 1; at: number };
type KeyValueStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const VERSION = /^[\w.+-]{1,40}$/;

// Chỉ giữ công nghệ có trong danh mục, mỗi mã một lần, theo thứ tự hiển thị, tối đa 30 như API.
export function cleanStack(raw: unknown): StackItem[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const items: StackItem[] = [];
  for (const entry of raw) {
    const id = entry && typeof entry === "object" ? (entry as StackItem).id : undefined;
    if (typeof id !== "string" || !techById(id) || seen.has(id)) continue;
    seen.add(id);
    const ver = (entry as StackItem).ver;
    items.push(typeof ver === "string" && VERSION.test(ver) ? { id, ver } : { id });
  }
  return items.sort((a, b) => techRank(a.id) - techRank(b.id)).slice(0, LIMITS.stack);
}

export function encodeDraft(draft: Draft, now: number): string {
  const stored: Stored = { v: 1, at: now, stack: cleanStack(draft.stack), name: draft.name.trim().slice(0, LIMITS.title) };
  return JSON.stringify(stored);
}

export function decodeDraft(raw: string | null, now: number): Draft | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<Stored>;
    if (value?.v !== 1 || typeof value.at !== "number" || now - value.at > DRAFT_TTL_MS || now < value.at - 60_000) return null;
    const stack = cleanStack(value.stack);
    if (stack.length === 0) return null;
    return { stack, name: typeof value.name === "string" ? value.name.slice(0, LIMITS.title) : "" };
  } catch {
    return null;
  }
}

export function saveDraft(stores: KeyValueStore[], draft: Draft, now = Date.now()) {
  const value = encodeDraft(draft, now);
  for (const store of stores) {
    try {
      store.setItem(DRAFT_KEY, value);
    } catch {
      // Chế độ riêng tư / bộ nhớ đầy: bỏ qua, người dùng chỉ phải dán lại.
    }
  }
}

// Đọc bản còn hạn đầu tiên (sessionStorage trước) rồi xoá ở mọi nơi, để không điền lại lần sau.
export function takeDraft(stores: KeyValueStore[], now = Date.now()): Draft | null {
  let draft: Draft | null = null;
  for (const store of stores) {
    try {
      draft ??= decodeDraft(store.getItem(DRAFT_KEY), now);
      store.removeItem(DRAFT_KEY);
    } catch {
      // Không đọc được storage: coi như không có bản nháp.
    }
  }
  return draft;
}

// Hai kho của trình duyệt; truy cập có thể ném lỗi (cookie bị chặn), nên bọc lại.
export function browserStores(): KeyValueStore[] {
  const stores: KeyValueStore[] = [];
  try {
    stores.push(window.sessionStorage);
  } catch {}
  try {
    stores.push(window.localStorage);
  } catch {}
  return stores;
}
