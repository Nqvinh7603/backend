import type { Locale } from "@/lib/i18n";

// Chữ của khối "Kết nối GitHub" ở /me, và kết quả API trả về qua ?connect= sau vòng sang GitHub.
export type ConnectOutcome = "linked" | "taken" | "already" | "failed";

const OUTCOMES: readonly string[] = ["linked", "taken", "already", "failed"];

export function connectOutcome(value: string | null): ConnectOutcome | null {
  return value && OUTCOMES.includes(value) ? (value as ConnectOutcome) : null;
}

const strings = {
  vi: {
    title: "Kết nối GitHub",
    hint: "Đăng nhập bằng GitHub, và dùng tên GitHub cho các tính năng cần đến nó.",
    connect: "Kết nối GitHub",
    disconnect: "Ngắt kết nối",
    disconnected: "Đã ngắt kết nối GitHub.",
    onlyWayIn: "GitHub đang là cách đăng nhập duy nhất. Đặt mật khẩu (Quên mật khẩu) hoặc đăng nhập Google trước khi ngắt.",
    failed: "Chưa làm được lúc này.",
    outcomes: {
      linked: "Đã kết nối GitHub.",
      taken: "Tài khoản GitHub này đã gắn với một tài khoản SteelReed khác.",
      already: "Bạn đã kết nối một tài khoản GitHub khác. Ngắt kết nối nó trước.",
      failed: "Chưa kết nối được GitHub. Hãy thử lại.",
    } satisfies Record<ConnectOutcome, string>,
  },
  en: {
    title: "Connect GitHub",
    hint: "Sign in with GitHub, and use your GitHub name for features that need it.",
    connect: "Connect GitHub",
    disconnect: "Disconnect",
    disconnected: "GitHub disconnected.",
    onlyWayIn: "GitHub is your only way to sign in. Set a password (Forgot password) or sign in with Google before disconnecting.",
    failed: "That didn't work right now.",
    outcomes: {
      linked: "GitHub connected.",
      taken: "This GitHub account is already linked to another SteelReed account.",
      already: "You already connected another GitHub account. Disconnect it first.",
      failed: "GitHub wasn't connected. Try again.",
    } satisfies Record<ConnectOutcome, string>,
  },
};

export function githubConnectionStrings(locale: Locale) {
  return strings[locale];
}
