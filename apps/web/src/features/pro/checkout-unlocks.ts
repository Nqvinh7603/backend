import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import type { PlanTier } from "./types";

// Khối "gói này mở gì cho bạn" ở trang thanh toán (27/12/2026): 21 ngày trước đó 60 người rời trang ngay khi thấy mã QR. Trang chỉ
// có giá và số tài khoản, không nhắc món người ta vừa muốn đọc. Phần thuần: đọc / ghi món vừa bị khoá và ghép chữ. Mọi con số đếm
// lúc build từ nội dung đang đăng, không viết cứng.

export type LockedItem = { title: string; topic?: string; max?: boolean };
export type TopicUnlocks = { title: string; pro: number; max: number };
export type UnlockCounts = { pro: number; max: number; exercises: number; topics: Record<string, TopicUnlocks> };

const KEY = "sr_last_lock";
const KEEP_MS = 24 * 3_600_000;

// Chỉ nhớ trong tab này (sessionStorage): đủ sống qua vòng đăng ký / đăng nhập, không gửi đi đâu.
export function rememberLocked(item: LockedItem, now = Date.now(), store: Pick<Storage, "setItem"> = window.sessionStorage) {
  try {
    store.setItem(KEY, JSON.stringify({ ...item, at: now }));
  } catch {
    // Bộ nhớ bị chặn hoặc đầy: trang thanh toán chỉ hiện dòng tổng.
  }
}

export function readLocked(now = Date.now(), store?: Pick<Storage, "getItem">): LockedItem | null {
  try {
    const raw = JSON.parse((store ?? window.sessionStorage).getItem(KEY) ?? "null") as (LockedItem & { at?: number }) | null;
    if (!raw || typeof raw.title !== "string" || !raw.title.trim() || typeof raw.at !== "number" || now - raw.at > KEEP_MS || raw.at > now + 60_000) return null;
    return { title: raw.title.slice(0, 200), ...(typeof raw.topic === "string" ? { topic: raw.topic } : {}), ...(raw.max === true ? { max: true } : {}) };
  } catch {
    return null;
  }
}

type Question = { id: string; topic: string; access: string; max?: true };

// Đếm câu cần trả phí (bỏ câu miễn phí: người xem đã có sẵn), mỗi câu một lần.
export function countUnlocks(deck: readonly Question[], topics: readonly { id: string; title: string }[], exercises: readonly { access: string }[]): UnlockCounts {
  const counts: UnlockCounts = { pro: 0, max: 0, exercises: exercises.filter((item) => item.access !== "free").length, topics: Object.fromEntries(topics.map(({ id, title }) => [id, { title, pro: 0, max: 0 }])) };
  const seen = new Set<string>();
  for (const question of deck) {
    if (question.access === "free" || seen.has(question.id)) continue;
    seen.add(question.id);
    const tier = question.max ? "max" : "pro";
    counts[tier] += 1;
    const topic = counts.topics[question.topic];
    if (topic) topic[tier] += 1;
  }
  return counts;
}

const copy = {
  vi: {
    label: "Gói này mở gì cho bạn",
    opens: (title: string) => `Mở ngay “${title}” bạn vừa xem`,
    notHere: (title: string) => `“${title}” chỉ có ở Pro Max, gói này chưa mở được`,
    topic: (count: string, topic: string) => `Thêm ${count} câu về ${topic}`,
    all: (questions: string, exercises: string) => `Tổng cộng mở thêm ${questions} câu phỏng vấn và ${exercises} bài tập code, SQL`,
  },
  en: {
    label: "What this plan opens for you",
    opens: (title: string) => `Opens “${title}”, which you just looked at`,
    notHere: (title: string) => `“${title}” is only in Pro Max, this plan does not open it`,
    topic: (count: string, topic: string) => `${count} more questions on ${topic}`,
    all: (questions: string, exercises: string) => `${questions} more interview questions and ${exercises} code and SQL exercises in total`,
  },
};

export type UnlockLine = { text: string; isMissing?: boolean };

// Các dòng cho gói đang chọn. Câu Max mà chọn gói Pro thì nói thẳng là gói này chưa mở, không để người ta trả tiền rồi mới biết.
export function unlockLines(locale: Locale, tier: PlanTier, counts: UnlockCounts, locked: LockedItem | null): { label: string; lines: UnlockLine[] } {
  const text = copy[locale];
  const number = (value: number) => new Intl.NumberFormat(intlLocale(locale)).format(value);
  const isMax = tier === "MAX";
  const lines: UnlockLine[] = [];
  const isOpened = !locked?.max || isMax;
  if (locked) lines.push(isOpened ? { text: text.opens(locked.title) } : { text: text.notHere(locked.title), isMissing: true });
  const topic = locked?.topic ? counts.topics[locked.topic] : undefined;
  if (topic) {
    // Câu vừa xem đã nằm ở dòng trên nên không đếm lại.
    const more = topic.pro + (isMax ? topic.max : 0) - (isOpened ? 1 : 0);
    if (more > 0) lines.push({ text: text.topic(number(more), topic.title) });
  }
  const questions = counts.pro + (isMax ? counts.max : 0);
  if (questions > 0) lines.push({ text: text.all(number(questions), number(counts.exercises)) });
  return { label: text.label, lines };
}
