// Cộng đồng Discord (chủ dự án duyệt 08/12/2026): một server mở cho mọi người. 14/12: server chưa có khu Pro/Max riêng,
// nên trang giá và thư không hứa. Link mời thật nằm ở API (CommunityClick.DISCORD_INVITE) và thư Pro (proDiscord.join); hằng
// số này giữ cùng giá trị để test và đối chiếu.
export const DISCORD_INVITE_URL = "https://discord.gg/SxdnzMqgVD";

// Chỗ người bấm link mời, là `detail` của sự kiện phễu community_clicked. fab = nút nổi góc phải dưới, sidebar = mục cuối
// sidebar/menu trượt (08/12/2026), mentor = dưới form ở /mentor/ (23/12/2026). API chỉ nhận đúng các giá trị này (CommunityClick.SURFACES), còn lại ghi "other".
export type CommunitySurface = "footer" | "home" | "pro" | "fab" | "sidebar" | "mentor";

// Link trên trang đi qua API (GET /api/go/discord, 08/12/2026): API đếm một lượt bấm (thành viên theo phiên, khách theo
// băm có khoá trong ngày, bot không tính, không cookie) rồi trả 302 tới link mời. Nhờ vậy khách cũng được đếm, và
// trình duyệt không phải tự báo phễu (không đếm hai lần).
export function communityHref(surface: CommunitySurface): string {
  return `/api/go/discord?from=${surface}`;
}
