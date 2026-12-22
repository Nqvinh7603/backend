// Email nhắc ôn, bài mới và ưu đãi: mặc định gửi, ai tắt thì thôi (22/12/2026). Phần thuần: dạng dữ liệu của API và trạng thái.

// Nguồn của những lần đồng ý đã lưu (trước 22/12/2026 trang có ô tích và lời mời ở nhiều chỗ). Giờ chỉ còn "settings".
export type ConsentSource = "signup" | "signup_reminder" | "prompt" | "checkout" | "paywall" | "settings" | "level_test" | "ai_grade" | "otto" | "daily";

// Các trường của GET /api/me và PUT /api/me/marketing. API cũ không có: mọi trường đều tuỳ chọn.
export type MarketingFields = {
  marketingConsentAt?: string | null;
  marketingConsentSource?: ConsentSource | null;
  marketingOptOutAt?: string | null;
};

export type MarketingResult = MarketingFields & { notifyNewPosts?: boolean };

// API có biết về email này không (để ẩn công tắc khi API là bản cũ).
export function supportsMailSwitch(me: MarketingFields | null | undefined) {
  return Boolean(me && "marketingOptOutAt" in me);
}

// Người này có đang nhận email nhắc ôn và ưu đãi không: có, trừ khi đã tắt. Không biết (khách, API cũ) thì coi như không,
// để trang không hứa nhắc ôn với người sẽ không được nhắc.
export function isMailOn(me: MarketingFields | null | undefined) {
  return supportsMailSwitch(me) && !me?.marketingOptOutAt;
}
