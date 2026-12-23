// Hộp "Góp ý & báo lỗi" (12/12/2026): phần thuần, có test. Ngữ cảnh tự gửi kèm (đường dẫn trang không có bí mật, ngôn ngữ,
// khung nhìn, năm lỗi console gần nhất đã che email / token), kiểm ảnh chụp (PNG / JPEG / WebP ≤ 2 MB), dựng thân request.
// API kiểm và làm sạch lại tất cả (apps/api bugreport: ReportText, ScreenshotImage).

export type FeedbackKind = "FEEDBACK" | "BUG";

export const MESSAGE_MIN = 10;
export const MESSAGE_MAX = 2000;
export const STEPS_MAX = 1000;
export const EXPECTED_MAX = 2000;
export const SCREENSHOT_MAX_BYTES = 2 * 1024 * 1024;
export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export const CONSOLE_KEEP = 5;
const CONSOLE_LINE_MAX = 300;

const SECRET_PARAMS = new Set(["token", "code", "state", "session", "key", "password", "email", "sig", "signature", "auth", "otp", "ticket"]);
const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
const TOKEN = /\b(eyJ[\w-]+\.[\w-]+\.[\w-]*|[A-Za-z0-9_\-+=]{24,})/g;

export function scrub(text: string): string {
  return text.replace(EMAIL, "[email]").replace(TOKEN, "[token]");
}

// Đường dẫn + tham số vô hại: bỏ origin, #, và mọi tham số giống bí mật (token, code, email…).
export function safePagePath(pathname: string, search: string): string {
  const params = new URLSearchParams(search);
  const kept = new URLSearchParams();
  for (const [name, value] of params) {
    const lower = name.toLowerCase();
    if (SECRET_PARAMS.has(lower) || lower.includes("token") || lower.includes("secret")) continue;
    if (scrub(value) !== value) continue;
    kept.append(name, value);
  }
  const query = kept.toString();
  return `${pathname}${query ? `?${query}` : ""}`;
}

// Bộ đệm vòng năm lỗi console gần nhất (một dòng, đã che, tối đa 300 ký tự), ghi từ lúc khung app chạy.
export class ErrorRing {
  private readonly items: string[] = [];

  push(raw: unknown) {
    const text = scrub(describe(raw)).replace(/\s+/g, " ").trim();
    if (!text) return;
    this.items.push(text.length > CONSOLE_LINE_MAX ? text.slice(0, CONSOLE_LINE_MAX) : text);
    if (this.items.length > CONSOLE_KEEP) this.items.shift();
  }

  snapshot(): string[] {
    return [...this.items];
  }
}

function describe(raw: unknown): string {
  if (raw instanceof Error) return `${raw.name}: ${raw.message}`;
  if (typeof raw === "string") return raw;
  try {
    return JSON.stringify(raw) ?? "";
  } catch {
    return String(raw);
  }
}

export const errorRing = new ErrorRing();
let isInstalled = false;

// Một lần cho cả trang: lỗi chưa bắt, promise bị từ chối, console.error. Không đổi hành vi gốc của console.
export function installErrorRing() {
  if (isInstalled || typeof window === "undefined") return;
  isInstalled = true;
  window.addEventListener("error", (event) => errorRing.push(event.error ?? event.message));
  window.addEventListener("unhandledrejection", (event) => errorRing.push(event.reason));
  const original = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    errorRing.push(args.map(describe).join(" "));
    original(...args);
  };
}

export type ScreenshotCheck = { ok: true } | { ok: false; reason: "type" | "size" };

export function checkScreenshot(file: { type: string; size: number }): ScreenshotCheck {
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) return { ok: false, reason: "type" };
  if (file.size > SCREENSHOT_MAX_BYTES) return { ok: false, reason: "size" };
  return { ok: true };
}

export type FeedbackForm = { kind: FeedbackKind; message: string; steps: string; expected: string; email: string };

export type FormError = "messageShort" | "messageLong" | "email" | null;

export function validateForm(form: FeedbackForm): FormError {
  const message = form.message.trim();
  if (message.length < MESSAGE_MIN) return "messageShort";
  if (message.length > MESSAGE_MAX) return "messageLong";
  const email = form.email.trim();
  if (email && !isEmail(email)) return "email";
  return null;
}

// Cùng khuôn với API (ReportText.VALID_EMAIL).
export function isEmail(value: string): boolean {
  return /^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$/.test(value);
}

export type FeedbackContext = { url: string; locale: string; viewport: string; consoleErrors: string[] };

// Thân POST /api/bug-reports. Tab Góp ý không gửi "cách tái hiện" / "mong đợi" (chỉ tab Báo lỗi có hai ô đó).
export function buildPayload(form: FeedbackForm, context: FeedbackContext, screenshot: string | null) {
  const isBug = form.kind === "BUG";
  return {
    kind: form.kind,
    message: form.message.trim(),
    steps: isBug && form.steps.trim() ? form.steps.trim().slice(0, STEPS_MAX) : undefined,
    expected: isBug && form.expected.trim() ? form.expected.trim().slice(0, EXPECTED_MAX) : undefined,
    email: form.email.trim() || undefined,
    context,
    screenshot: screenshot ?? undefined,
  };
}
