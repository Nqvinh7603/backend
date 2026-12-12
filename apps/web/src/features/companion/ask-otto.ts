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
export type OttoErrorKey = "quota" | "rate" | "paused" | "notConfigured" | "refused" | "failed" | "signIn" | "tooLong";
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

// --- kho hội thoại (một tab, mất khi tải lại trang) ------------------------------------------------------------------

type ChatState = { messages: OttoMessage[]; status: OttoStatus | null };

let chat: ChatState = { messages: [], status: null };
let nextId = 1;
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

export function setStatus(status: OttoStatus | null) {
  emit({ status });
}

export function addMessage(message: Omit<OttoMessage, "id">) {
  const id = nextId++;
  emit({ messages: [...chat.messages, { ...message, id }] });
  return id;
}

export function updateMessage(id: number, change: (message: OttoMessage) => OttoMessage) {
  emit({ messages: chat.messages.map((m) => (m.id === id ? change(m) : m)) });
}

export function clearChat() {
  emit({ messages: [] });
}
