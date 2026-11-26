// Khớp Username.java ở API: 3–30 ký tự a-z, 0-9, - và _, đầu và cuối là chữ hoặc số, không "--" / "__", không từ dành riêng.
// Chỉ để báo lỗi sớm trên form; API vẫn là nơi quyết (và trả username_taken khi trùng).
const FORMAT = /^[a-z0-9][a-z0-9_-]{1,28}[a-z0-9]$/;
const RESERVED = new Set(["admin", "administrator", "root", "system", "owner", "moderator", "mod", "editor", "member", "staff", "support", "help", "api", "app", "www", "mail", "email", "u", "user", "users", "me", "my", "profile", "profiles", "settings", "account", "login", "logout", "signin", "signup", "register", "auth", "oauth", "invite", "admin-console", "leaderboard", "ranking", "posts", "post", "book", "roadmap", "interview", "review", "architecture", "project", "vocab", "privacy", "terms", "about", "search", "tags", "en", "vi", "null", "undefined", "anonymous", "guest", "everyone", "official", "security", "abuse", "steelreed", "steel-reed", "vinhnq", "backend", "so-on-backend", "sob"]);

export type UsernameError = "username_invalid" | "username_reserved";

export function normalizeUsername(raw: string) {
  return raw.trim().toLowerCase();
}

export function usernameError(raw: string): UsernameError | null {
  const name = normalizeUsername(raw);
  if (!FORMAT.test(name) || name.includes("--") || name.includes("__")) return "username_invalid";
  if (RESERVED.has(name) || name.startsWith("admin") || name.startsWith("steelreed")) return "username_reserved";
  return null;
}
