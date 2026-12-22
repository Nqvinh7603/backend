// Ai nhận đáp án của bí kíp phỏng vấn (quyết định của chủ site, 26/11/2026). Mỗi câu có cờ truy cập (frontmatter
// `access:`, ghi đè được ở tab Nội dung của trang quản trị, xem features/content/status.ts):
//   free  kiến thức phổ biến: mọi tài khoản đọc đủ đáp án
//   pro   bí kíp: chỉ Pro (hoặc quản trị có quyền, "bypass") đọc được; người khác chỉ thấy tên câu, chủ đề và bảng mời Pro
// Câu pro còn có hạn mức số câu khác nhau mỗi ngày (API đếm), watermark, chặn chép, nhật ký xem. Phỏng vấn thử: chỉ Pro.
// proxy.ts phân loại URL bằng hàm dưới đây (path đã qua normalizeGatePath), hỏi cờ truy cập đã tính (frontmatter + ghi đè)
// rồi mới chọn route để trả: trang đầy đủ hay trang khoá /locked (không có chữ nào của đáp án). Trang đầy đủ của câu pro
// không bao giờ được trả cho người chưa có Pro, dưới bất kỳ biến thể URL nào.
export type ProRoute =
  // Trang một câu hỏi: /interview/<chủ đề>/<slug>
  | { kind: "question"; topic: string; slug: string }
  // Đáp án một câu (JSON) cho Ôn lại / Phỏng vấn thử: /interview/answers/<chủ đề>/<slug>
  | { kind: "answer"; topic: string; slug: string }
  // Gõ thẳng URL trang khoá / bản xem trước cho khách: đưa về URL chuẩn (proxy tự chọn bản đúng hạng)
  | { kind: "locked"; topic: string; slug: string }
  | { kind: "preview"; topic: string; slug: string }
  // Phỏng vấn thử: chỉ Pro
  | { kind: "mock" };

// Đoạn thứ hai sau /interview/ không phải tên chủ đề.
const RESERVED = new Set(["answers", "mock", "quiz", "review", "skim"]);

export function classifyProRoute(path: string): ProRoute | null {
  const parts = path.split("/").filter(Boolean);
  if (parts[0] !== "interview") return null;
  if (parts[1] === "mock") return { kind: "mock" };
  if (parts[1] === "answers" && parts.length === 4) return { kind: "answer", topic: parts[2], slug: parts[3] };
  if (parts.length < 3 || RESERVED.has(parts[1])) return null;
  if (parts.length === 3) return { kind: "question", topic: parts[1], slug: parts[2] };
  if (parts.length === 4 && parts[3] === "locked") return { kind: "locked", topic: parts[1], slug: parts[2] };
  if (parts.length === 4 && parts[3] === "preview") return { kind: "preview", topic: parts[1], slug: parts[2] };
  return null;
}

// Prefetch suy đoán của trình duyệt (Sec-Purpose / Purpose: prefetch, Speculation Rules): không phải lượt mở thật, nên không
// được tính vào hạn mức ngày và không nhận đáp án pro (proxy trả 204 rỗng). Header prefetch của router Next
// (Next-Router-Prefetch, RSC…) bị Next bỏ trước khi tới proxy, nên mọi Link tới trang câu hỏi đặt prefetch={false}:
// lướt danh sách câu không tốn lượt của Pro. Kiểm hai header Next vẫn giữ, phòng khi Next đổi cách làm.
export function isPrefetch(headers: Headers) {
  return headers.get("next-router-prefetch") === "1" || headers.has("next-router-segment-prefetch") || /prefetch/i.test(headers.get("purpose") ?? "") || /prefetch/i.test(headers.get("sec-purpose") ?? "");
}

// Quyết định của proxy cho đáp án một câu cần trả phí, trước khi hỏi API (hàm thuần, có test):
//   open    trả bản đầy đủ, không ghi gì (câu free, quản trị bypass, "xem với vai trò" Pro / Max)
//   locked  trả trang khoá ngay, không hỏi API, không trừ lượt
//   ask     hỏi API (ghi lượt xem / hạn mức của Pro, hay một lượt thử với câu pro)
// Câu max (21/12/2026): chỉ phiên đọc được câu Max (maxQuestions: Max, quản trị, người đặt mua Pro trước 22/12/2026 đang có Pro; API
// tính) qua tiếp; Pro thường, lượt thử và "xem với vai trò" Pro đều bị khoá. Câu pro_only và max không lượt thử nào mở.
export type QuestionGate = "open" | "locked" | "ask";
export function questionGate({ access, isPro, bypass, viewAs, maxQuestions }: { access: "free" | "pro" | "pro_only" | "max"; isPro: boolean; bypass: boolean; viewAs: boolean; maxQuestions: boolean }): QuestionGate {
  if (access === "free" || bypass) return "open";
  if (access === "max" && !maxQuestions) return "locked";
  if (viewAs) return isPro ? "open" : "locked";
  if (!isPro && (access === "pro_only" || access === "max")) return "locked";
  return "ask";
}
