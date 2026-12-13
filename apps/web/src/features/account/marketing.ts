// Đồng ý nhận email ưu đãi (Nghị định 91/2020, 13/2023: phải đồng ý trước, rõ ràng; im lặng hay ô tích sẵn không tính).
// Phần thuần: dạng dữ liệu của API, cookie mang lựa chọn qua vòng Google, khi nào hiện thẻ hỏi ở Hôm nay.

// signup_reminder: ô đăng ký "Nhắc tôi lịch ôn và gửi ưu đãi qua email" (từ 07/12/2026); signup: câu chữ cũ.
// level_test, ai_grade, otto, daily: lời mời "1 câu phỏng vấn mỗi tuần" (13/12/2026), mỗi chỗ đặt một nguồn (optin-prompt.tsx).
export type ConsentSource = "signup" | "signup_reminder" | "prompt" | "checkout" | "paywall" | "settings" | OptInSource;

export type OptInSource = "level_test" | "ai_grade" | "otto" | "daily";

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

// Lời gọi API của dòng "Bật nhắc lịch ôn qua email?": "Bật" là đồng ý rõ ràng (nguồn prompt); "Không" chỉ ẩn dòng 7 ngày,
// không ghi từ chối (người dùng vẫn bật được ở /me, và được hỏi lại sau 7 ngày).
export function promptRequest(choice: PromptChoice): { path: string; method: "PUT" | "POST"; body?: { consent: true; source: "prompt" } } {
  return choice === "accept" ? { path: "/me/marketing", method: "PUT", body: { consent: true, source: "prompt" } } : { path: "/me/marketing/dismiss", method: "POST" };
}

// Lời mời "1 câu phỏng vấn mỗi tuần": "Đồng ý" ghi đồng ý với nguồn của chỗ đặt; "Để sau" dùng chung lệnh hoãn của thẻ ở Hôm nay
// (server ẩn mọi lời hỏi 7 ngày, không ghi từ chối).
export function optInRequest(choice: PromptChoice, source: OptInSource): { path: string; method: "PUT" | "POST"; body?: { consent: true; source: OptInSource } } {
  return choice === "accept" ? { path: "/me/marketing", method: "PUT", body: { consent: true, source } } : { path: "/me/marketing/dismiss", method: "POST" };
}

// Có hiện lời mời không: chỉ tài khoản thật (không "xem với vai trò" / đăng nhập hộ), server bảo hiện (chưa đồng ý, chưa tắt,
// không đang hoãn), và chưa trả lời ở chỗ khác trong lần xem này. Khách: không bao giờ.
export function optInVisible(viewer: { id: number } | null | undefined, real: (MarketingFields & { id: number }) | null | undefined, answeredThisVisit: boolean) {
  return Boolean(viewer && real && viewer.id === real.id && !answeredThisVisit && shouldShowPrompt(real));
}

// Dải mỏng trên đầu trang: tối đa một lần mỗi ngày (ngày theo giờ máy), không chen với banner của site, không ở Hôm nay
// (đã có thẻ hỏi riêng). lastShownDay là ngày đã hiện gần nhất, đọc từ localStorage lúc tải trang (null nếu chưa / không đọc được).
export function dailyBarDue(lastShownDay: string | null, today: string, isBannerVisible: boolean, isHomePage: boolean) {
  return !isBannerVisible && !isHomePage && lastShownDay !== today;
}

export function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export const DAILY_BAR_KEY = "sr_optin_day";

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
