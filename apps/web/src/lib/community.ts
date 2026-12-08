// Cộng đồng Discord (chủ dự án duyệt 08/12/2026): mở cho mọi người, có khu "⭐ PRO" khoá cho thành viên Pro (mở tay).
// Một chỗ duy nhất giữ link mời; chân trang, thẻ ở Hôm nay và trang /pro đều đọc từ đây. Thư (API) ghi chữ discord.gg/… riêng.
export const DISCORD_INVITE_URL = "https://discord.gg/SxdnzMqgVD";

// Chỗ người bấm link mời, là `detail` của sự kiện phễu community_clicked.
export type CommunitySurface = "footer" | "home" | "pro";
