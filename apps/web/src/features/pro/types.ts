// Dạng dữ liệu Pro mà Spring Boot trả (apps/api, gói pro). Chỉ kiểu, không gọi mạng: dùng được ở cả server lẫn client.
export type Tier = "MEMBER" | "PRO";
// endsAt: ngày cuối (ngày Việt Nam, gồm cả ngày đó); until: lúc hết thật (00:00 giờ Việt Nam hôm sau, ISO) cho đồng hồ đếm
// ngược; startsOn: ngày đầu. limited = false: không giới hạn suất (ưu đãi cuối năm), hiện đếm ngược thay vì "còn N suất".
// API trước 13/12/2026 không có startsOn / until / limited.
// personal: ưu đãi riêng của người này (Pro dùng thử vừa hết hạn, xem ExpiryOffer), không phải ưu đãi chung của site.
export type PlanPromo = { priceVnd: number; remaining: number; endsAt?: string | null; startsOn?: string | null; until?: string | null; limited?: boolean; personal?: boolean };
// Ưu đãi khi Pro dùng thử hết hạn (API 13/12/2026): REMINDER = Pro còn chạy, hết lúc proEndsAt (trong 2 ngày tới);
// OFFER = planCode giá priceVnd thay vì regularVnd tới offerEndsAt (48 giờ sau lúc hết). Thiếu / null = không có.
export type ExpiryOffer = { stage: "REMINDER" | "OFFER"; proEndsAt: string; offerEndsAt: string; planCode: string; priceVnd: number; regularVnd?: number | null };
// lifetime: Pro trọn đời (không ngày hết; months khi đó vô nghĩa). API trước 05/12/2026 không có trường này.
// bonusMonths: tháng tặng thêm nếu trả tiền bây giờ (tuần ra mắt, chỉ gói 3 tháng); 0 hoặc thiếu (API cũ) = không có.
// days > 0: gói tính theo ngày (Pro 7 ngày, từ 13/12/2026), months khi đó là 0. Thiếu (API cũ) = gói theo tháng.
// tier MAX: gói Pro Max · Thực chiến (chạy trên Pro). Từ 22/12/2026: mọi Pro còn lại (trả phí, combo, tặng, được cấp) tạm
// dừng khi Max chạy và chạy tiếp khi Max hết; không trừ tiền Pro vào giá Max. Thiếu (API cũ) = PRO.
// maxDiscount: giá Max không cần nhập mã (ưu đãi ra mắt có ngày hết thật, hoặc -20% cho Pro trọn đời; lấy cái thấp hơn).
// keep: mua gói Max này bây giờ thì Pro của bạn được giữ bao nhiêu ngày, chạy tiếp từ lúc nào (null = không có Pro).
export type PlanTier = "PRO" | "MAX";
export type MaxDiscount = { kind: "launch" | "lifetime"; priceVnd: number; percentOff?: number | null; endsAt?: string | null };
export type ProKeep = { days: number; lifetime: boolean; resumesAt: string };
// weekCreditVnd: đã mua gói 7 ngày trong 7 ngày qua nên số tiền đó trừ vào gói này (promo khi ấy là giá đã trừ, personal);
// null / thiếu = không có (API trước 13/12/2026 cũng vậy).
// course: slug khoá học (courseAsPlan); gói Pro / Max không có.
// nextPriceVnd từ nextPriceFrom, availableUntil (ngừng bán): thay đổi đã báo trước, xem price-change.ts. null / thiếu = không có.
export type ProPlan = { code: string; name: string; priceVnd: number; months: number; days?: number; promo?: PlanPromo | null; lifetime?: boolean; bonusMonths?: number; tier?: PlanTier; maxDiscount?: MaxDiscount | null; keep?: ProKeep | null; weekCreditVnd?: number | null; course?: string; nextPriceVnd?: number | null; nextPriceFrom?: string | null; availableUntil?: string | null };
export type ProRequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
export type ProRequest = { id: number; status: ProRequestStatus; goal?: string | null; profileUrl?: string | null; createdAt: string; decidedAt?: string | null; decisionNote?: string | null };
export type OrderStatus = "PENDING" | "PAID_CLAIMED" | "CONFIRMED" | "EXPIRED" | "CANCELLED";
export type ProOrder = {
  code: string;
  plan: string;
  planName?: string;
  amountVnd: number;
  regularPriceVnd?: number;
  promo?: boolean;
  months: number;
  days?: number;
  status: OrderStatus;
  createdAt: string;
  expiresAt: string;
  claimedAt?: string | null;
  confirmedAt?: string | null;
  qrPayload?: string | null;
  accountName?: string;
  memo?: string;
  // Mã giảm giá đã áp và loại giảm giá thắng (API mới); amountVnd luôn là số tiền cuối cùng phải chuyển.
  voucherCode?: string | null;
  discount?: "promo" | "voucher" | "lifetime" | null;
  lifetime?: boolean;
  tier?: PlanTier | "NOTEBOOK" | "COMBO" | "COURSE";
  // tier COURSE: khoá học, mua một lần, giữ mãi (months = days = 0).
  // Đơn sổ tay (tier NOTEBOOK): id sổ tay, hoặc "all" = trọn bộ. Không có thời hạn (months = days = 0).
  // Đơn combo (tier COMBO, notebook "all"): months tháng Pro + trọn bộ sổ tay, một lần trả.
  notebook?: string | null;
  // Tiền đã trừ vào đơn, amountVnd là số sau khi trừ: gói 7 ngày (weekCredit), hoặc Pro còn lại creditDays ngày ở đơn Max tạo
  // trước 22/12/2026 (luật cũ, đơn mới không còn).
  creditVnd?: number;
  creditDays?: number;
  // creditVnd là tiền gói 7 ngày đã trả, trừ vào đơn này (nâng cấp trong 7 ngày, 13/12/2026).
  weekCredit?: boolean;
};
// Lượt dùng thử Pro hôm nay của thành viên chưa Pro (API đếm theo ngày giờ Việt Nam, mỗi câu / bài chỉ tính một lần).
export type TrialCount = { used: number; limit: number; remaining: number };
// posts: lượt đọc đủ bài Pro (API trước 05/12/2026 chưa có).
// GET /api/pro/plans (công khai, 07/12/2026): lượt dùng thử Pro mỗi ngày của tài khoản miễn phí, lấy từ cấu hình API
// (app.pro.trial.*). Bảng mời của khách ghi đúng các số này. API cũ không có trường này.
export type TrialAllowance = { answersPerDay: number; codePerDay: number; mocksPerDay: number; postsPerDay: number };
export type TrialStatus = { answers: TrialCount; code: TrialCount; mock: TrialCount; posts?: TrialCount; resetAt?: string | null };
export type ProStatus = {
  tier: Tier;
  bypass: boolean;
  entitlement?: { source: "MANUAL" | "INVITE" | "PAYMENT" | "REFERRAL"; startsAt?: string; expiresAt?: string | null } | null;
  request?: ProRequest | null;
  plans: ProPlan[];
  paymentsEnabled: boolean;
  // Tiền về được ngân hàng báo tự động (SePay): Pro mở trong khoảng một phút, không chờ chủ site duyệt.
  autoConfirm?: boolean;
  order?: ProOrder | null;
  // null với Pro / quản trị; thiếu hẳn khi API là bản cũ (chưa có dùng thử).
  trial?: TrialStatus | null;
  // Pro của chính thành viên không có ngày hết (gói trọn đời): không mua thêm gói Pro nào nữa (Max vẫn mua được). Thiếu với API cũ.
  lifetime?: boolean;
  // Max đang chạy: tới until; sau đó Pro thêm proDays ngày tới proUntil (proLifetime: Pro trọn đời chạy tiếp). null = không có Max.
  max?: { until: string; proAfter: boolean; proDays: number; proUntil?: string | null; proLifetime: boolean } | null;
  // Thấy được Max (đã ra mắt, hoặc nhân sự xem trước). Thiếu (API cũ) = không.
  maxVisible?: boolean;
  // Combo Pro 3 tháng + trọn bộ 6 sổ tay (11/12/2026) khi mình mua được (sổ tay mở cho mình, chưa có đủ 6 cuốn, không Pro trọn đời).
  combo?: ProCombo | null;
  // Số người (không tính nhân sự) đã trả đơn Pro / Max trong 7 ngày qua; null khi dưới 3 hoặc API cũ (13/12/2026).
  paidThisWeek?: number | null;
  // Lộ trình ôn của mình có buổi phỏng vấn trong 10 ngày tới: gắn nhãn gói 7 ngày (không chọn sẵn, không tạo đơn).
  interviewSoon?: boolean;
  expiryOffer?: ExpiryOffer | null;
  // Chưa từng có đơn nào được xác nhận: gói 7 ngày được làm nổi ("Thử 7 ngày trước"). Thiếu (API cũ) = không biết.
  neverPaid?: boolean;
  // Người mua sớm (đặt đơn có Pro trước 22/12/2026): có Pro là đọc được câu chỉ có ở Max, nên không mời Max bằng số câu đó.
  earlyBuyer?: boolean;
  proof?: SiteProof | null;
  // Khoá học mình mua được: null khi chưa mở cho mình hoặc đã mua (23/12/2026). Thiếu (API cũ) = không có.
  // Các khoá học người này mua được. course: khoá đầu tiên, API bản cũ chỉ có trường này.
  courses?: CourseOffer[];
  course?: CourseOffer | null;
};

// Khoá học bán ở trang thanh toán (API ProController.CourseBody): mua một lần, giữ mãi. listPriceVnd: giá thường.
export type CourseOffer = { code: string; slug: string; name: string; priceVnd: number; listPriceVnd: number };

export const coursesFor = (status: Pick<ProStatus, "courses" | "course"> | null) => status?.courses ?? (status?.course ? [status.course] : []);
export const courseAsPlan = (course: CourseOffer): ProPlan => ({ code: course.code, name: course.name, priceVnd: course.priceVnd, months: 0, tier: "PRO", course: course.slug });

// Số thật từ cơ sở dữ liệu (API SiteProof, cache 10 phút); mỗi số null khi dưới 20 để không trông yếu.
export type SiteProof = { members?: number | null; gradedThisWeek?: number | null; passedThisWeek?: number | null; paidMembers?: number | null };

// Combo Pro + sổ tay (API ProCombo): một giá cho mọi người, không áp mã giảm giá / ưu đãi. separateVnd: PRO_3M + NB_ALL mua
// rời theo giá đang bán cho mình (null = không biết), trong đó separateProVnd là phần Pro (thiếu = API cũ, tính theo giá thường);
// savingVnd: phần tiết kiệm (0 = không rẻ hơn). Hiển thị thì qua comboDeal (combo.ts).
export type ProCombo = { code: string; name: string; priceVnd: number; months: number; separateProVnd?: number | null; separateVnd?: number | null; savingVnd: number };

// "Tiết kiệm 29k": số tiền làm tròn xuống nghìn, viết gọn kiểu Việt Nam (cả hai ngôn ngữ, như giá).
export const formatThousands = (amount: number) => `${Math.floor(amount / 1000)}k`;

// Combo dưới dạng một gói Pro (chọn gói, tự tạo đơn): tầng PRO, months tháng, không ưu đãi.
export const comboAsPlan = (combo: ProCombo): ProPlan => ({ code: combo.code, name: combo.name, priceVnd: combo.priceVnd, months: combo.months, tier: "PRO" });

// 79000 → "79.000đ" (cả hai ngôn ngữ: giá bằng đồng, viết kiểu Việt Nam).
export function formatVnd(amount: number) {
  return `${new Intl.NumberFormat("vi-VN").format(amount)}đ`;
}

// Giá đang áp cho gói: giá ưu đãi khi còn suất và chưa hết hạn, ngược lại giá thường.
// API chỉ gửi promo khi ưu đãi đang áp, nên không có now thì tin API, không đọc đồng hồ: Next (cacheComponents) báo lỗi nếu
// Client Component gọi Date.now() lúc dựng sẵn trang (/pro bị 500). Có now thì so với until (lúc hết thật); endsAt chỉ là
// ngày nên Date.parse ra 07:00 sáng ngày cuối giờ Việt Nam, chỉ dùng khi API cũ không gửi until.
export function effectivePrice(plan: ProPlan, now?: number) {
  const promo = plan.promo;
  const end = promo?.until ?? promo?.endsAt;
  const isActive = Boolean(promo && promo.remaining > 0 && (!end || now === undefined || Date.parse(end) > now));
  const price = isActive ? promo!.priceVnd : plan.priceVnd;
  // Giá Max không cần mã (ra mắt / Pro trọn đời): API đã chọn cái thấp hơn; không cộng dồn với ưu đãi khác.
  const max = plan.maxDiscount && plan.maxDiscount.priceVnd < price ? plan.maxDiscount.priceVnd : null;
  return { price: max ?? price, regular: plan.priceVnd, isPromo: isActive && max === null, remaining: isActive && max === null ? promo!.remaining : 0 };
}

export const isMaxPlan = (plan: Pick<ProPlan, "tier">) => plan.tier === "MAX";

// Gói Pro (bảng mời Pro, nút "Mở khoá Pro"): gói Max không bao giờ lẫn vào đây.
export const proPlansOnly = (plans: ProPlan[]) => plans.filter((plan) => !isMaxPlan(plan));

// Mã gói trọn đời (API tạo ở V25). Dùng khi dữ liệu chưa mang cờ lifetime (danh sách đơn của quản trị).
export const LIFETIME_PLAN = "PRO_LIFE";

export const isLifetime = (plan: Pick<ProPlan, "lifetime">) => plan.lifetime === true;

// Gói tính theo ngày (Pro 7 ngày): không có "giá mỗi tháng", không được tặng tháng ra mắt.
export const isDayPlan = (plan: Pick<ProPlan, "days">) => (plan.days ?? 0) > 0;

// Độ dài gói tính bằng ngày để so ngắn dài (tháng ≈ 30 ngày); trọn đời là vô hạn.
function planLength(plan: ProPlan) {
  if (isLifetime(plan)) return Infinity;
  return isDayPlan(plan) ? plan.days! : plan.months * 30;
}

// Gói có thời hạn trước (ngắn → dài), gói trọn đời cuối cùng: thứ tự hiện trên trang so sánh và trang thanh toán.
export function planOrder(a: ProPlan, b: ProPlan) {
  return planLength(a) - planLength(b);
}

// Giá thấp nhất mỗi tháng để ghi trên nút "Mở khoá Pro" (vd. "từ 16.583đ/tháng" thì khó đọc: làm tròn xuống nghìn).
export function cheapestPlan(plans: ProPlan[]) {
  return proPlansOnly(plans).sort((a, b) => effectivePrice(a).price - effectivePrice(b).price)[0];
}

const LINKEDIN_GITHUB = /^https?:\/\/(?:(?:[a-z]{2,3}\.)?linkedin\.com|(?:www\.)?github\.com)\/[^\s]{1,250}$/i;

// Link hồ sơ hay được dán thiếu https://, thêm hộ trước khi kiểm và gửi.
export function profileLink(raw: string) {
  const link = raw.trim();
  return link && !/^https?:\/\//i.test(link) ? `https://${link}` : link;
}

// Form "Dùng thử Pro 1 ngày": cần link LinkedIn hoặc GitHub (23/12/2026), mục tiêu thì không bắt buộc; gộp lại tối đa 500 ký tự (API
// kiểm lại).
export function validateRequest(goal: string, profileUrl: string): "too_long" | "no_url" | "bad_url" | null {
  const link = profileLink(profileUrl);
  if (!link) return "no_url";
  if (goal.length + link.length > 500) return "too_long";
  return LINKEDIN_GITHUB.test(link) ? null : "bad_url";
}
