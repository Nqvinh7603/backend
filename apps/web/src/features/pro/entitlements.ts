// Quyền dùng các mục chỉ dành cho Pro Max (Review PR, lab sự cố, dự án thực chiến): một nguồn sự thật ở API
// (Entitlements.canUse / start trong gói pro). Web chỉ hỏi GET /api/pro/features/{feature}?item=<slug> để vẽ khoá và
// dòng "còn N lượt thử"; module phục vụ mục đó tự gọi start() ở server khi thành viên bắt đầu (lượt thử trừ ở đó).
//
// Ma trận (09/12/2026): Free 1 lượt thử mỗi loại, Pro 3, Max mọi mục, nhân sự (bypass) mọi mục. Một lượt thử bị trừ khi
// mục được bắt đầu lần đầu; mở lại không trừ. Hết Max: mục đã làm vẫn mở để xem (readOnly). Lượt thử chạy cả khi Pro Max
// chưa ra mắt (10/12/2026): khi đó câu "hết lượt" mời lên Pro (Free) hoặc báo Max sắp ra mắt (Pro), không mời mua Max.
// NOT_LAUNCHED: API không còn trả, giữ trong kiểu cho bản cũ.

export type MaxFeature = "review-pr" | "incident-lab" | "project-full";

export type FeatureReason = "STAFF" | "MAX" | "STARTED" | "TRIAL" | "PAST_MAX" | "LOCKED" | "NOT_LAUNCHED";

export type FeatureAccess = { allowed: boolean; readOnly: boolean; reason: FeatureReason; trialsUsed: number; trialsLimit: number; trialsLeft: number };

export const featureAccessPath = (feature: MaxFeature, item: string) => `/pro/features/${feature}?item=${encodeURIComponent(item)}`;

// Làm được (nộp bài, chạy tiếp), không chỉ xem lại.
export const canWork = (access: FeatureAccess | null | undefined) => !!access && access.allowed && !access.readOnly;

// Bắt đầu mục này có tốn một lượt thử không (để nút ghi "Dùng 1 lượt thử").
export const spendsTrial = (access: FeatureAccess | null | undefined) => access?.reason === "TRIAL";

export const PRO_PAGE = "/me/pro/";

// Câu ngắn dưới nút / trên ổ khoá. null = không cần ghi gì (Max, nhân sự, mục đã mở bằng lượt thử).
// maxLaunched: Pro Max đã bán (GET /api/level-test/enabled → maxLaunched). Chưa bán thì không mời mua Max.
export function accessNote(locale: "vi" | "en", access: FeatureAccess | null | undefined, maxLaunched = false): string | null {
  if (!access) return null;
  const vi = locale === "vi";
  switch (access.reason) {
    case "TRIAL":
      return vi ? `Bắt đầu sẽ dùng 1 lượt thử (còn ${access.trialsLeft}/${access.trialsLimit}).` : `Starting uses 1 trial (${access.trialsLeft}/${access.trialsLimit} left).`;
    case "PAST_MAX":
      return vi ? "Pro Max đã hết: bạn vẫn xem lại được bài đã làm, chưa làm thêm được." : "Pro Max has ended: you can still review your work, but not submit more.";
    case "LOCKED":
    case "NOT_LAUNCHED":
      return lockedNote(locale, access, maxLaunched);
    default:
      return null;
  }
}

// Hết lượt thử. Trước khi Max ra mắt: Free (1 lượt) được mời lên Pro, Pro (3 lượt) được báo Max sắp ra mắt.
function lockedNote(locale: "vi" | "en", access: FeatureAccess, maxLaunched: boolean): string {
  const vi = locale === "vi";
  if (access.trialsLimit <= 0) return vi ? "Phần này dành cho Pro Max." : "This is part of Pro Max.";
  if (maxLaunched) return vi ? `Bạn đã dùng hết ${access.trialsLimit} lượt thử. Mở Pro Max để làm mọi bài.` : `You used all ${access.trialsLimit} trials. Get Pro Max to do every item.`;
  if (access.trialsLimit < 3) return vi ? "Bạn đã dùng hết lượt thử. Lên Pro để có 3 lượt mỗi loại." : "You used your free trial. Get Pro for 3 trials of each kind.";
  return vi ? "Bạn đã dùng hết 3 lượt thử của Pro. Pro Max (mở mọi bài) sắp ra mắt." : "You used all 3 Pro trials. Pro Max (every item) is coming soon.";
}

// Link đi kèm câu hết lượt: Free lên Pro; sau khi Max ra mắt, ai cũng mở Max. Pro trước khi Max ra mắt: không có gì để mua.
export function accessLink(locale: "vi" | "en", access: FeatureAccess | null | undefined, maxLaunched = false): { href: string; label: string } | null {
  if (!access || access.allowed) return null;
  const vi = locale === "vi";
  if (maxLaunched || access.trialsLimit <= 0) return { href: PRO_PAGE, label: vi ? "Mở Pro Max" : "Get Pro Max" };
  if (access.trialsLimit < 3) return { href: PRO_PAGE, label: vi ? "Lên Pro" : "Get Pro" };
  return null;
}

// Khách (chưa đăng nhập): mỗi loại có 1 lượt thử miễn phí sau khi đăng nhập.
export const guestTrialNote = (locale: "vi" | "en") => (locale === "vi" ? "Đăng nhập để thử miễn phí 1 bài" : "Sign in to try 1 item free");
export const signInLabel = (locale: "vi" | "en") => (locale === "vi" ? "Đăng nhập" : "Sign in");
export const lockedTitle = (locale: "vi" | "en") => (locale === "vi" ? "Bài này đang khoá" : "This item is locked");
