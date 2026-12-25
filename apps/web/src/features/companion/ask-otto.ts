// "Hỏi Otto" (12/12/2026): phần thuần (để test) và kho hội thoại trong bộ nhớ của tab. Câu trả lời đến qua SSE từ
// POST /api/otto/ask: sự kiện sources (nguồn), delta ({ t }), done (kết quả + hạn mức). Lịch sử gửi lại tối đa 6 tin gần nhất;
// máy chủ cắt lại và kiểm tra. Chữ của Otto chỉ hiện link nội bộ (bắt đầu bằng "/"), không bao giờ nhúng HTML.

export const MAX_QUESTION = 500;
export const HISTORY_TURNS = 6;

export type OttoSource = { title: string; href: string; locked: boolean };
export type OttoOutcome = "OK" | "REFUSED" | "TRUNCATED" | "INVALID" | "FAILED";
export type OttoDone = { outcome: OttoOutcome; noSource: boolean; used: number; limit: number };
export type OttoStatus = { configured: boolean; paused: boolean; tier: "FREE" | "PRO" | "MAX"; used: number; limit: number; maxChars: number };
// error: mã hiện cho người xem (quota, rate, paused, notConfigured, refused, failed, signIn).
export type OttoErrorKey = "quota" | "rate" | "paused" | "notConfigured" | "refused" | "failed" | "signIn" | "tooLong" | "warned" | "locked";
export type OttoMessage = { id: number; role: "user" | "assistant"; text: string; sources?: OttoSource[]; streaming?: boolean; error?: OttoErrorKey };

// --- SSE ---------------------------------------------------------------------------------------------------------

export type SseEvent = { event: string; data: string };

// Ghép từng mẩu text của luồng thành sự kiện (một sự kiện kết thúc bằng dòng trống). Chấp nhận \r\n.
export function createSseParser(onEvent: (event: SseEvent) => void) {
  let buffer = "";
  return (chunk: string) => {
    buffer += chunk.replace(/\r\n/g, "\n");
    let end = buffer.indexOf("\n\n");
    while (end >= 0) {
      const block = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      let event = "message";
      const data: string[] = [];
      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
      }
      if (data.length > 0) onEvent({ event, data: data.join("\n") });
      end = buffer.indexOf("\n\n");
    }
  };
}

// Mã lỗi API → khoá chữ hiện cho người xem.
export function errorKey(status: number, code?: string): OttoErrorKey {
  if (status === 401) return "signIn";
  if (code === "otto_quota") return "quota";
  if (code === "otto_warned") return "warned";
  if (code === "otto_locked") return "locked";
  if (code === "ai_rate_limited") return "rate";
  if (code === "ai_paused") return "paused";
  if (code === "ai_not_configured") return "notConfigured";
  if (status === 400) return "tooLong";
  return "failed";
}

export function outcomeError(outcome: OttoOutcome): OttoErrorKey | undefined {
  if (outcome === "OK") return undefined;
  return outcome === "REFUSED" ? "refused" : "failed";
}

// Lịch sử gửi kèm: các tin đã xong, không lỗi, tối đa HISTORY_TURNS tin cuối.
export function historyFor(messages: readonly OttoMessage[]) {
  return messages
    .filter((m) => !m.streaming && !m.error && m.text.trim())
    .slice(-HISTORY_TURNS)
    .map((m) => ({ role: m.role, text: m.text.slice(0, m.role === "user" ? MAX_QUESTION : 1500) }));
}

// --- nguồn dưới câu trả lời (13/12/2026: gọn, gập sẵn; máy chủ đã lọc, đây chặn thêm lần nữa) ---------------------------

export const MAX_SOURCES = 3;

// Tối đa MAX_SOURCES nguồn, bỏ trùng link.
export function shownSources(sources: readonly OttoSource[] | undefined): OttoSource[] {
  const seen = new Set<string>();
  return (sources ?? []).filter((s) => !seen.has(s.href) && seen.add(s.href)).slice(0, MAX_SOURCES);
}

// Chủ đề của câu hỏi lấy từ link "/interview/{chủ đề}/{slug}/" (cả bản /en); link khác → "".
export function sourceTopic(href: string) {
  return href.match(/^(?:\/en)?\/interview\/([^/]+)\//)?.[1] ?? "";
}

export function remaining(used: number, limit: number) {
  return Math.max(0, limit - used);
}

// --- chữ của Otto: đoạn, danh sách "- ", `code`, **đậm**, [link](/đường-dẫn) --------------------------------------

export type Inline = { kind: "text" | "code" | "bold"; text: string } | { kind: "link"; text: string; href: string };
export type Block = { kind: "p"; inline: Inline[] } | { kind: "ul"; items: Inline[][] };

const INLINE = /`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

// Chỉ link nội bộ (bắt đầu bằng "/" nhưng không phải "//") thành thẻ <a>; còn lại giữ chữ của link.
export function isInternalHref(href: string) {
  return href.startsWith("/") && !href.startsWith("//") && !href.includes("\\");
}

export function inlineTokens(text: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
    const index = match.index ?? 0;
    if (index > last) out.push({ kind: "text", text: text.slice(last, index) });
    if (match[1] !== undefined) out.push({ kind: "code", text: match[1] });
    else if (match[2] !== undefined) out.push({ kind: "bold", text: match[2] });
    else if (isInternalHref(match[4])) out.push({ kind: "link", text: match[3], href: match[4] });
    else out.push({ kind: "text", text: match[3] });
    last = index + match[0].length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out;
}

export function blocks(text: string): Block[] {
  const out: Block[] = [];
  for (const chunk of text.split(/\n{2,}/)) {
    const lines = chunk.split("\n").filter((line) => line.trim());
    if (lines.length === 0) continue;
    if (lines.every((line) => /^\s*[-*] /.test(line))) {
      out.push({ kind: "ul", items: lines.map((line) => inlineTokens(line.replace(/^\s*[-*] /, ""))) });
    } else {
      out.push({ kind: "p", inline: inlineTokens(lines.join(" ")) });
    }
  }
  return out;
}

// Chữ để chép: bỏ cú pháp Markdown, link thành "chữ (https://steelreed.com/đường-dẫn)".
export function plainText(text: string, origin: string) {
  return text
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label: string, href: string) => (isInternalHref(href) ? `${label} (${origin}${href})` : label))
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1");
}

// --- gợi ý, lời chào ---------------------------------------------------------------------------------------------

export type SuggestionKey = "start" | "pro" | "quota" | "tx" | "cram";

// Bốn câu gợi ý theo người xem: ai đã có Pro / Max thì hỏi về hạn mức chấm AI thay cho "Pro khác gì".
export function suggestionKeys(tier: OttoStatus["tier"] | null | undefined): SuggestionKey[] {
  return ["start", tier === "PRO" || tier === "MAX" ? "quota" : "pro", "tx", "cram"];
}

// Tên gọi trong lời chào: tên tiếng Việt gọi bằng chữ cuối ("Nguyễn Quang Vinh" → "Vinh"), tiếng Anh bằng chữ đầu.
// Không có tên, tên là email hay quá dài → không gọi tên.
export function firstName(name: string | undefined | null, locale: "vi" | "en") {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return undefined;
  const word = locale === "vi" ? words[words.length - 1] : words[0];
  return word.includes("@") || word.length > 20 ? undefined : word;
}

// --- cuộc trò chuyện gần đây (localStorage của trình duyệt, tối đa 5, lỗi lưu trữ thì bỏ qua) -------------------------

export const HISTORY_KEY = "sr-otto-history";
export const MAX_CONVERSATIONS = 5;

export type OttoConversation = { id: string; title: string; at: number; messages: { role: "user" | "assistant"; text: string; sources?: OttoSource[] }[] };

// Đọc lại an toàn: chuỗi hỏng, sai dạng → bỏ.
export function parseConversations(raw: string | null): OttoConversation[] {
  if (!raw) return [];
  try {
    const value = JSON.parse(raw) as unknown;
    if (!Array.isArray(value)) return [];
    return value
      .filter((c): c is OttoConversation => Boolean(c) && typeof c.id === "string" && typeof c.title === "string" && typeof c.at === "number" && Array.isArray(c.messages))
      .slice(0, MAX_CONVERSATIONS);
  } catch {
    return [];
  }
}

// Cuộc trò chuyện từ các tin đã xong, không lỗi; tiêu đề là câu hỏi đầu (cắt 80 ký tự). Không có tin nào → null.
export function toConversation(id: string, messages: readonly OttoMessage[], at: number): OttoConversation | null {
  const kept = messages.filter((m) => !m.streaming && !m.error && m.text.trim()).map((m) => ({ role: m.role, text: m.text, ...(m.sources ? { sources: m.sources } : {}) }));
  const first = kept.find((m) => m.role === "user");
  if (!first) return null;
  return { id, title: first.text.slice(0, 80), at, messages: kept };
}

// Đưa lên đầu (thay bản cũ cùng id), giữ tối đa MAX_CONVERSATIONS.
export function upsertConversation(list: readonly OttoConversation[], conversation: OttoConversation) {
  return [conversation, ...list.filter((c) => c.id !== conversation.id)].slice(0, MAX_CONVERSATIONS);
}

function readConversations() {
  try {
    return parseConversations(window.localStorage.getItem(HISTORY_KEY));
  } catch {
    return [];
  }
}

function writeConversations(list: OttoConversation[]) {
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
  } catch {
    // Chế độ riêng tư / bị chặn: lịch sử chỉ còn trong tab.
  }
}

function newId() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

// --- kho hội thoại (một tab; cuộc trò chuyện đã xong được lưu vào "gần đây") ------------------------------------------

type ChatState = { messages: OttoMessage[]; status: OttoStatus | null; conversationId: string; recent: OttoConversation[] };

let chat: ChatState = { messages: [], status: null, conversationId: "", recent: [] };
let nextId = 1;
let isRecentLoaded = false;
const listeners = new Set<() => void>();

export function getChat() {
  return chat;
}

export function subscribeChat(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emit(next: Partial<ChatState>) {
  chat = { ...chat, ...next };
  listeners.forEach((listener) => listener());
}

// Đọc "gần đây" một lần, sau khi gắn ở trình duyệt.
export function loadRecent() {
  if (isRecentLoaded) return;
  isRecentLoaded = true;
  emit({ recent: readConversations(), conversationId: chat.conversationId || newId() });
}

export function setStatus(status: OttoStatus | null) {
  emit({ status });
}

export function addMessage(message: Omit<OttoMessage, "id">) {
  const id = nextId++;
  emit({ messages: [...chat.messages, { ...message, id }], conversationId: chat.conversationId || newId() });
  return id;
}

export function updateMessage(id: number, change: (message: OttoMessage) => OttoMessage) {
  emit({ messages: chat.messages.map((m) => (m.id === id ? change(m) : m)) });
}

// Lưu cuộc trò chuyện đang mở vào "gần đây" (gọi khi một câu trả lời xong).
export function saveConversation() {
  const conversation = toConversation(chat.conversationId || newId(), chat.messages, Date.now());
  if (!conversation) return;
  const recent = upsertConversation(chat.recent, conversation);
  writeConversations(recent);
  emit({ recent, conversationId: conversation.id });
}

// "Cuộc trò chuyện mới": cuộc đang mở đã nằm trong "gần đây" (lưu sau mỗi câu trả lời), chỉ cần mở trang trắng.
export function newConversation() {
  emit({ messages: [], conversationId: newId() });
}

export function openConversation(id: string) {
  const conversation = chat.recent.find((c) => c.id === id);
  if (!conversation) return;
  emit({ conversationId: id, messages: conversation.messages.map((m) => ({ ...m, id: nextId++ })) });
}

export function clearChat() {
  newConversation();
}
