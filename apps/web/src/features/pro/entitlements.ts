// Quyền dùng các mục chỉ dành cho Pro Max (Review PR, lab sự cố, dự án thực chiến): một nguồn sự thật ở API
// (Entitlements.canUse / start trong gói pro). Web chỉ hỏi GET /api/pro/features/{feature}?item=<slug> để vẽ khoá và
// dòng "còn N lượt thử"; module phục vụ mục đó tự gọi start() ở server khi thành viên bắt đầu (lượt thử trừ ở đó).
//
// Ma trận (09/12/2026): Free 1 lượt thử mỗi loại, Pro 3, Max mọi mục, nhân sự (bypass) mọi mục. Một lượt thử bị trừ khi
// mục được bắt đầu lần đầu; mở lại không trừ. Hết Max: mục đã làm vẫn mở để xem (readOnly). Max chưa ra mắt: chỉ nhân sự.

export type MaxFeature = "review-pr" | "incident-lab" | "project-full";

export type FeatureReason = "STAFF" | "MAX" | "STARTED" | "TRIAL" | "PAST_MAX" | "LOCKED" | "NOT_LAUNCHED";

export type FeatureAccess = { allowed: boolean; readOnly: boolean; reason: FeatureReason; trialsUsed: number; trialsLimit: number; trialsLeft: number };

export const featureAccessPath = (feature: MaxFeature, item: string) => `/pro/features/${feature}?item=${encodeURIComponent(item)}`;

// Làm được (nộp bài, chạy tiếp), không chỉ xem lại.
export const canWork = (access: FeatureAccess | null | undefined) => !!access && access.allowed && !access.readOnly;

// Bắt đầu mục này có tốn một lượt thử không (để nút ghi "Dùng 1 lượt thử").
export const spendsTrial = (access: FeatureAccess | null | undefined) => access?.reason === "TRIAL";

// Câu ngắn dưới nút / trên ổ khoá. null = không cần ghi gì (Max, nhân sự, mục đã mở bằng lượt thử).
export function accessNote(locale: "vi" | "en", access: FeatureAccess | null | undefined): string | null {
  if (!access) return null;
  const vi = locale === "vi";
  switch (access.reason) {
    case "TRIAL":
      return vi ? `Bắt đầu sẽ dùng 1 lượt thử (còn ${access.trialsLeft}/${access.trialsLimit}).` : `Starting uses 1 trial (${access.trialsLeft}/${access.trialsLimit} left).`;
    case "PAST_MAX":
      return vi ? "Pro Max đã hết: bạn vẫn xem lại được bài đã làm, chưa làm thêm được." : "Pro Max has ended: you can still review your work, but not submit more.";
    case "LOCKED":
      return access.trialsLimit > 0
        ? vi ? `Bạn đã dùng hết ${access.trialsLimit} lượt thử. Mở Pro Max để làm mọi bài.` : `You used all ${access.trialsLimit} trials. Get Pro Max to do every item.`
        : vi ? "Phần này dành cho Pro Max." : "This is part of Pro Max.";
    default:
      return null;
  }
}
