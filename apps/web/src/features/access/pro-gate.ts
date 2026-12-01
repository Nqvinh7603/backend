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
