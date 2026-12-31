// Ai xem được gì: khách đọc được Hôm nay, bài viết, thư viện bài, trang tác giả, Lộ trình (05/12/2026: chỉ tên bài, tiến
// độ nằm ở trình duyệt), phần xem trước của Phỏng vấn và của Mô phỏng / Bài tập (dưới đây). Đọc theo chương (tóm tắt cả
// bài chỉ cho thành viên), phần đầy đủ của Phỏng vấn, Mô phỏng, Bài tập và phần của tôi cần đăng nhập.
// /review (cũ) chuyển sang /interview/review nên vẫn chặn.
// Dùng chung cho proxy.ts (chặn ở server, trước khi trả HTML) và sidebar (hiện ổ khoá), để hai nơi không lệch nhau.
// /welcome: bước chào mừng một lần sau đăng ký (features/welcome), chỉ cho thành viên.
export const GATED_PREFIXES = ["/book", "/review", "/interview", "/architecture", "/project", "/practice", "/me", "/admin", "/welcome"] as const;
// Màn xác thực: không tính vào hạn mức khách (proxy.ts), không lập chỉ mục.
export const AUTH_PREFIXES = ["/login", "/signup", "/forgot-password", "/reset-password", "/invite"] as const;
// Công khai nhưng không đáng lập chỉ mục: màn thao tác (huỷ đăng ký, ôn thẻ; trang có meta noindex) và dữ liệu JSON
// cho trình duyệt (DATA_PREFIXES, robots.txt chặn hẳn). /tags (308 sang Thư viện) để ngỏ cho máy tìm kiếm đi theo chuyển hướng.
export const DATA_PREFIXES = ["/search", "/vocab/data"] as const;
// /leaderboard: đổi 15 phút một lần, dựng phía trình duyệt (meta noindex, follow). /u/<tên> (hồ sơ công khai) thì lập chỉ mục.
// /share: trang khoe điểm trắc nghiệm, mỗi kết quả một URL, không đáng lập chỉ mục; /s: thẻ kết quả (AI chấm, Kiểm tra trình độ). /level-test: Kiểm tra trình độ chưa ra
// mắt (features/level-test/gate.ts, 404 với người không có cờ); ra mắt thì bỏ khỏi đây và thêm trang giới thiệu vào sitemap.
// /review-pr: tính năng chưa ra mắt (404 với mọi người trừ chủ site, features/review-pr/gate.ts); không ghi vào robots.txt để khỏi lộ.
// /notebook: Sổ tay chưa ra mắt (cùng cổng chủ site, features/notebook/gate.ts).
// /courses: ra mắt 26/12/2026; chương từ 2 trở đi tự khai noindex ở trang và ở proxy (isIndexableCourse).
// /cart: giỏ hàng, công khai để khách xem trọn đơn trước khi đăng nhập (features/cart).
// /incident-labs: Sự cố production, cùng luật với /review-pr (features/incident-labs/gate.ts).
export const NOINDEX_PREFIXES = ["/unsubscribe", "/vocab/practice", "/leaderboard", "/share", "/s", "/level-test", "/review-pr", "/incident-labs", "/notebooks", "/cart", ...DATA_PREFIXES] as const;

// Máy tìm kiếm được lập chỉ mục trang này không (path đã bỏ /en): sitemap, robots.txt và meta robots cùng đọc từ đây.
export function isIndexable(path: string) {
  const matches = (prefix: string) => path === prefix || path === `${prefix}/` || path.startsWith(`${prefix}/`);
  // Route nội bộ /preview/… không bao giờ là URL công khai: bản xem trước lập chỉ mục dưới URL chuẩn của nó.
  return !isGated(path) && !AUTH_PREFIXES.some(matches) && !NOINDEX_PREFIXES.some(matches) && !matches(PREVIEW_ROUTE_PREFIX);
}

// Cookie phiên do Spring Boot đặt (httpOnly). Proxy hỏi lại API (GET /api/auth/session) trước khi trả trang cần đăng nhập.
export const SESSION_COOKIE = "SESSION";
// Trang định mở trước khi đi đăng nhập Google; đăng nhập xong quay về đây.
export const NEXT_COOKIE = "sob_next";

// Phỏng vấn mở một phần cho khách (01/12/2026, để máy tìm kiếm và người được chia sẻ link đọc được): mục lục, nhóm / chủ đề
// và trang một câu hỏi (khách nhận bản xem trước: câu free chỉ có thẻ chốt, câu pro chỉ có tên câu; proxy.ts chọn bản).
// Lướt nhanh, Ôn lại, Phỏng vấn thử, đáp án JSON và URL /locked, /preview gõ thẳng vẫn cần đăng nhập.
export const INTERVIEW_MEMBER_PREFIXES = ["/interview/skim", "/interview/review", "/interview/mock", "/interview/answers", "/interview/ai", "/interview/duel"] as const;

export function isGuestInterviewPath(path: string) {
  const parts = path.split("/").filter(Boolean);
  if (parts[0] !== "interview" || parts.length > 3) return false;
  return !INTERVIEW_MEMBER_PREFIXES.some((prefix) => prefix === `/interview/${parts[1]}`);
}

// Mô phỏng và Bài tập mở bản xem trước cho khách (05/12/2026, để máy tìm kiếm đọc được): mục lục (/architecture,
// /project, /practice/sql: cùng một trang cho mọi người, trạng thái của thành viên tải phía trình duyệt) và trang một
// luồng / một bài. Trang một mục: proxy.ts viết lại ngầm sang /<lang>/preview/<loại>/<slug>/ cho người chưa đăng nhập
// (tên, đề, sơ đồ tĩnh, vài bước đầu; không chạy code, không lời giải, không gợi ý), thành viên nhận trang đầy đủ như cũ.
// Khách và máy tìm kiếm nhận cùng một bản (không cloaking). Dữ liệu chấm / lời giải SQL vẫn cần đăng nhập.
// Bài mẫu mở cho mọi người (22/12/2026): Review PR, sự cố production và AWS lab chỉ có bài sau cổng đăng nhập, nên mỗi loại có
// một bài mẫu viết riêng, tĩnh, giống nhau cho mọi người (features/practice/samples). Không phải bài thật của gói nào.
export const PRACTICE_SAMPLES = ["review-pr", "incident-labs", "aws-labs"] as const;
export type PracticeSample = (typeof PRACTICE_SAMPLES)[number];
export type GuestPreview = { kind: "list" } | { kind: "architecture" | "project" | "practice" | "sql"; slug: string };
export const PREVIEW_MEMBER_PREFIXES = ["/practice/sql/data", "/practice/sql/solution"] as const;
// Route của bản xem trước: chỉ proxy viết lại vào đây; gõ thẳng thì proxy đưa về URL chuẩn.
export const PREVIEW_ROUTE_PREFIX = "/preview";

const SLUG = /^[a-z0-9][a-z0-9-]{0,119}$/;

export function classifyGuestPreview(path: string): GuestPreview | null {
  const parts = path.split("/").filter(Boolean);
  if (parts.length === 1 && (parts[0] === "architecture" || parts[0] === "project")) return { kind: "list" };
  // Trang gom Luyện tập (/practice/) và các bài mẫu.
  if (parts[0] === "practice" && (parts.length === 1 || (parts.length === 3 && parts[1] === "sample" && (PRACTICE_SAMPLES as readonly string[]).includes(parts[2])))) return { kind: "list" };
  // Chạy từng dòng (/practice/trace/): cùng một trang cho mọi người, ví dụ đã ghi sẵn; chạy code riêng thì API đòi đăng nhập.
  if (parts[0] === "practice" && parts[1] === "trace") return parts.length === 2 ? { kind: "list" } : null;
  if (parts[0] === "practice" && parts[1] === "sql") {
    if (parts.length === 2) return { kind: "list" };
    if (parts.length === 3 && parts[2] !== "data" && parts[2] !== "solution" && SLUG.test(parts[2])) return { kind: "sql", slug: parts[2] };
    return null;
  }
  if (parts.length !== 2 || !SLUG.test(parts[1])) return null;
  if (parts[0] === "architecture" || parts[0] === "project" || parts[0] === "practice") return { kind: parts[0], slug: parts[1] };
  return null;
}

// URL chuẩn của một bản xem trước (path không có /en, có dấu / cuối).
export function guestPreviewPath(preview: Exclude<GuestPreview, { kind: "list" }>) {
  return preview.kind === "sql" ? `/practice/sql/${preview.slug}/` : `/${preview.kind}/${preview.slug}/`;
}

export function isPreviewRoute(path: string) {
  return path === PREVIEW_ROUTE_PREFIX || path.startsWith(`${PREVIEW_ROUTE_PREFIX}/`);
}

// /preview/<loại>/<slug> (route nội bộ, gõ thẳng) → bản xem trước tương ứng để đưa về URL chuẩn; null nếu không khớp.
export function previewRouteTarget(path: string): Exclude<GuestPreview, { kind: "list" }> | null {
  const [root, kind, slug, ...rest] = path.split("/").filter(Boolean);
  if (`/${root}` !== PREVIEW_ROUTE_PREFIX || rest.length || !slug || !SLUG.test(slug)) return null;
  return kind === "architecture" || kind === "project" || kind === "practice" || kind === "sql" ? { kind, slug } : null;
}

// Tiền tố robots.txt chặn: phần cần đăng nhập, trừ những trang Phỏng vấn, Mô phỏng, Bài tập khách đọc được.
const GUEST_OPEN_PREFIXES = new Set<string>(["/interview", "/architecture", "/project", "/practice"]);
export const ROBOTS_GATED_PREFIXES = [...GATED_PREFIXES.filter((prefix) => !GUEST_OPEN_PREFIXES.has(prefix)), ...INTERVIEW_MEMBER_PREFIXES, ...PREVIEW_MEMBER_PREFIXES, PREVIEW_ROUTE_PREFIX];

// path đã bỏ tiền tố /en.
export function isGated(path: string) {
  if (isGuestInterviewPath(path) || classifyGuestPreview(path)) return false;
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

// Pathname giải mã được không (/posts/%ff/ thì không): Next ném lỗi giải mã khi khớp tham số route và trả 500; proxy trả 404.
export function isDecodablePath(pathname: string) {
  try {
    decodeURIComponent(pathname);
    return true;
  } catch {
    return false;
  }
}

// Đoạn cuối có đuôi file (.rsc, .html, .txt, .json…): không phải URL trang mà người dùng mở.
export function hasFileSuffix(pathname: string) {
  const last = pathname.split("/").filter(Boolean).pop() ?? "";
  return last.includes(".");
}

// ?next= cho khách bị chặn ở trang cần đăng nhập: đường dẫn (thêm / cuối) GIỮ query, để link như /me/pro/?gift=THREADS20
// đăng ký xong quay về đúng mã (08/12/2026). safeNext ở màn đăng nhập vẫn kiểm lại.
export function gatedNext(pathname: string, search: string) {
  return `${pathname.endsWith("/") ? pathname : `${pathname}/`}${search}`;
}

const NEXT_BASE = "http://next.invalid";
// Ký tự điều khiển (trình duyệt bỏ \t \n \r nên "/\t/evil.com" thành "//evil.com") và dấu \ (trình duyệt coi như /).
const UNSAFE_NEXT_CHARS = /[\x00-\x1f\x7f\\]/;

// Chỉ nhận đường dẫn nội bộ, tránh open redirect (//evil.com, /\t/evil.com, https://…). Kiểm cả dạng giải mã một lần
// (giá trị có thể là cookie chưa giải mã), rồi để URL phân giải: khác origin là bỏ. Trả về pathname+search+hash đã chuẩn hoá.
export function safeNext(value: string | null | undefined) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return null;
  }
  if (UNSAFE_NEXT_CHARS.test(value) || UNSAFE_NEXT_CHARS.test(decoded) || decoded.startsWith("//")) return null;
  let url: URL;
  try {
    url = new URL(value, NEXT_BASE);
  } catch {
    return null;
  }
  if (url.origin !== NEXT_BASE) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}
