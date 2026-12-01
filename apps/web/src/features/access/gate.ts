// Ai xem được gì: khách đọc được Hôm nay, bài viết, thư viện bài, trang tác giả và phần xem trước của Phỏng vấn (dưới đây); lộ trình, Đọc theo chương,
// Phỏng vấn, Mô phỏng, Bài tập (cả /practice: Luyện code, Luyện SQL) và phần của tôi cần đăng nhập. /review (cũ) chuyển sang /interview/review nên vẫn chặn.
// Dùng chung cho proxy.ts (chặn ở server, trước khi trả HTML) và sidebar (hiện ổ khoá), để hai nơi không lệch nhau.
export const GATED_PREFIXES = ["/roadmap", "/book", "/review", "/interview", "/architecture", "/project", "/practice", "/me", "/admin"] as const;
// Màn xác thực: không tính vào hạn mức khách (proxy.ts), không lập chỉ mục.
export const AUTH_PREFIXES = ["/login", "/signup", "/forgot-password", "/reset-password", "/invite"] as const;
// Công khai nhưng không đáng lập chỉ mục: màn thao tác (huỷ đăng ký, ôn thẻ; trang có meta noindex) và dữ liệu JSON
// cho trình duyệt (DATA_PREFIXES, robots.txt chặn hẳn). /tags (308 sang Thư viện) để ngỏ cho máy tìm kiếm đi theo chuyển hướng.
export const DATA_PREFIXES = ["/search", "/vocab/data"] as const;
// /leaderboard: đổi 15 phút một lần, dựng phía trình duyệt (meta noindex, follow). /u/<tên> (hồ sơ công khai) thì lập chỉ mục.
// /share: trang khoe điểm trắc nghiệm, mỗi kết quả một URL, không đáng lập chỉ mục.
export const NOINDEX_PREFIXES = ["/unsubscribe", "/vocab/practice", "/leaderboard", "/share", ...DATA_PREFIXES] as const;

// Máy tìm kiếm được lập chỉ mục trang này không (path đã bỏ /en): sitemap, robots.txt và meta robots cùng đọc từ đây.
export function isIndexable(path: string) {
  const matches = (prefix: string) => path === prefix || path === `${prefix}/` || path.startsWith(`${prefix}/`);
  return !isGated(path) && !AUTH_PREFIXES.some(matches) && !NOINDEX_PREFIXES.some(matches);
}

// Cookie phiên do Spring Boot đặt (httpOnly). Proxy hỏi lại API (GET /api/auth/session) trước khi trả trang cần đăng nhập.
export const SESSION_COOKIE = "SESSION";
// Trang định mở trước khi đi đăng nhập Google; đăng nhập xong quay về đây.
export const NEXT_COOKIE = "sob_next";

// Phỏng vấn mở một phần cho khách (01/12/2026, để máy tìm kiếm và người được chia sẻ link đọc được): mục lục, nhóm / chủ đề
// và trang một câu hỏi (khách nhận bản xem trước: câu free chỉ có thẻ chốt, câu pro chỉ có tên câu; proxy.ts chọn bản).
// Lướt nhanh, Ôn lại, Phỏng vấn thử, đáp án JSON và URL /locked, /preview gõ thẳng vẫn cần đăng nhập.
export const INTERVIEW_MEMBER_PREFIXES = ["/interview/skim", "/interview/quiz", "/interview/review", "/interview/mock", "/interview/answers"] as const;

export function isGuestInterviewPath(path: string) {
  const parts = path.split("/").filter(Boolean);
  if (parts[0] !== "interview" || parts.length > 3) return false;
  return !INTERVIEW_MEMBER_PREFIXES.some((prefix) => prefix === `/interview/${parts[1]}`);
}

// Tiền tố robots.txt chặn: phần cần đăng nhập, trừ những trang Phỏng vấn khách đọc được.
export const ROBOTS_GATED_PREFIXES = [...GATED_PREFIXES.filter((prefix) => prefix !== "/interview"), ...INTERVIEW_MEMBER_PREFIXES];

// path đã bỏ tiền tố /en.
export function isGated(path: string) {
  if (isGuestInterviewPath(path)) return false;
  return GATED_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

// Đưa mọi biến thể của một URL về dạng so được với GATED_PREFIXES, để không lách được cổng bằng cách viết khác đi:
// %72oadmap, /ROADMAP, //roadmap, /vi/roadmap, /en/roadmap, /roadmap.rsc, /book/x.prefetch.rsc, /roadmap.segments/_tree.segment.rsc.
// Tên route không có dấu chấm, nên mọi thứ từ dấu chấm đầu tiên của một đoạn trở đi đều là đuôi của Next, bỏ đi khi so.
export function normalizeGatePath(pathname: string) {
  let path = pathname;
  for (let i = 0; i < 3 && path.includes("%"); i++) {
    try {
      path = decodeURIComponent(path);
    } catch {
      break;
    }
  }
  path = path.toLowerCase().replace(/\\/g, "/").replace(/\/{2,}/g, "/");
  const segments: string[] = [];
  for (const raw of path.split("/")) {
    if (raw === "..") segments.pop();
    const segment = raw.replace(/\..*$/, "").trim();
    if (segment) segments.push(segment);
  }
  if (segments[0] === "vi" || segments[0] === "en") segments.shift();
  return `/${segments.join("/")}`;
}

// Dùng ở proxy: path là pathname thô của request (còn /en, /vi, đuôi .rsc…).
export function isGatedRequest(pathname: string) {
  return isGated(normalizeGatePath(pathname));
}

// Đoạn cuối có đuôi file (.rsc, .html, .txt, .json…): không phải URL trang mà người dùng mở.
export function hasFileSuffix(pathname: string) {
  const last = pathname.split("/").filter(Boolean).pop() ?? "";
  return last.includes(".");
}

// Chỉ nhận đường dẫn nội bộ, tránh open redirect (//evil.com, https://…).
export function safeNext(value: string | null | undefined) {
  return value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : null;
}
