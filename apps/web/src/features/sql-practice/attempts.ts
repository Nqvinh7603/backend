// Số lần nộp sai của từng bài SQL, chỉ trong trình duyệt này (localStorage, không đồng bộ tài khoản): đủ cho luật
// "lời giải mở sau 3 lần sai". Đọc / ghi lỗi (chế độ riêng tư, chặn lưu trữ) thì coi như 0, trang vẫn chạy.
const KEY = "steelreed-sql-attempts";
export const ATTEMPTS_FOR_SOLUTION = 3;

function read(): Record<string, number> {
  try {
    const value = JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as unknown;
    return value && typeof value === "object" ? (value as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function getAttempts(slug: string) {
  const value = read()[slug];
  return typeof value === "number" && value > 0 ? value : 0;
}

export function addAttempt(slug: string) {
  const all = read();
  all[slug] = (all[slug] ?? 0) + 1;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Không lưu được thì đếm trong phiên này thôi.
  }
  return all[slug];
}

export const progressKey = (slug: string) => `sql:${slug}`;
