// Đồng ý nhận email ưu đãi (Nghị định 91/2020, 13/2023: phải đồng ý trước, rõ ràng; im lặng hay ô tích sẵn không tính).
// Phần thuần: dạng dữ liệu của API, cookie mang lựa chọn qua vòng Google, khi nào hiện thẻ hỏi ở Hôm nay.

// signup_reminder: ô đăng ký "Nhắc tôi lịch ôn và gửi ưu đãi qua email" (từ 07/12/2026); signup: câu chữ cũ.
export type ConsentSource = "signup" | "signup_reminder" | "prompt" | "checkout" | "paywall" | "settings";

// Các trường mới của GET /api/me và PUT /api/me/marketing. API cũ không có: mọi trường đều tuỳ chọn.
export type MarketingFields = {
  marketingConsentAt?: string | null;
  marketingConsentSource?: ConsentSource | null;
  marketingOptOutAt?: string | null;
  marketingPrompt?: boolean;
};

export type MarketingResult = MarketingFields & { notifyNewPosts?: boolean };

// Cookie ngắn hạn đặt lúc bấm nút Google ở màn đăng ký: API chỉ đọc khi tài khoản vừa được tạo, rồi xoá.
export const CONSENT_COOKIE = "sr_mc";

export function consentCookie(checked: boolean, secure: boolean) {
  const tail = `; Path=/; SameSite=Lax${secure ? "; Secure" : ""}`;
  return checked ? `${CONSENT_COOKIE}=1; Max-Age=600${tail}` : `${CONSENT_COOKIE}=; Max-Age=0${tail}`;
}

// Chỉ hiện thẻ hỏi khi server nói rõ là hiện (API cũ không có trường này: không bao giờ hiện).
export function shouldShowPrompt(me: MarketingFields | null | undefined) {
  return me?.marketingPrompt === true;
}

export type PromptChoice = "accept" | "decline";

// Lời gọi API của dòng "Bật nhắc lịch ôn qua email?": "Bật" là đồng ý rõ ràng (nguồn prompt); "Không" chỉ ẩn dòng 30 ngày,
// không ghi từ chối (người dùng vẫn bật được ở /me, và được hỏi lại sau 30 ngày).
export function promptRequest(choice: PromptChoice): { path: string; method: "PUT" | "POST"; body?: { consent: true; source: "prompt" } } {
  return choice === "accept" ? { path: "/me/marketing", method: "PUT", body: { consent: true, source: "prompt" } } : { path: "/me/marketing/dismiss", method: "POST" };
}

// Dòng "Nhận mã giảm giá" ở trang thanh toán / khung khoá Pro: API mới, chưa đồng ý và chưa từ chối.
export function offerOptInVisible(me: MarketingFields | null | undefined) {
  return supportsConsent(me) && !me?.marketingConsentAt && !me?.marketingOptOutAt;
}

// API có biết về đồng ý không (để ẩn công tắc ở /me khi API là bản cũ).
export function supportsConsent(me: MarketingFields | null | undefined) {
  return Boolean(me && "marketingConsentAt" in me);
}

export type ConsentStatus = "consented" | "optedOut" | "unasked";

// Trạng thái hiển thị ở bảng Người dùng và /me. Thiếu trường mới (API cũ): dựa vào ô bản tin cũ.
export function consentStatus(fields: MarketingFields & { newsletter?: boolean }): ConsentStatus {
  if (!("marketingConsentAt" in fields)) return fields.newsletter ? "consented" : "unasked";
  if (fields.marketingConsentAt) return "consented";
  if (fields.marketingOptOutAt) return "optedOut";
  return "unasked";
}
