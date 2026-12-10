// GET /api/profiles/{username} và /api/leaderboard (apps/api profile/web).
export type DayCount = { day: string; count: number };
export type ProfileStats = {
  streak: number;
  longestStreak: number;
  activeDaysWeek: number;
  questionsLearned: number;
  questionsWeek: number;
  vocabLearned: number;
  postsRead: string[];
  activity: DayCount[];
  lastActiveDay?: string | null;
};
// verifiedLevel: huy hiệu Pro Max "Trình độ đã xác thực" (bài kiểm tra trình độ gần nhất không bị gắn cờ); null khi không hiện (không có Max). Thiếu với API cũ.
export type VerifiedLevel = { level: "junior" | "middle" | "senior"; verifiedAt: string };
export type PublicProfile = { username: string; name?: string; avatarUrl?: string; joinedAt: string; stats: ProfileStats; computedAt: string; verifiedLevel?: VerifiedLevel | null };
// Từ 06/12/2026 mọi dòng có name/avatarUrl (như header); username chỉ khi hồ sơ công khai (để link). alias (6 ký tự, API băm từ id có khoá,
// không lộ id hay email) luôn có để nhận ra dòng của mình, và là tên thay thế khi name rỗng.
export type LeaderboardRow = { position: number; rank: number; username?: string | null; name?: string | null; avatarUrl?: string | null; alias?: string | null; value: number };
export type LeaderboardPage = { period: "week" | "all"; metric: "streak" | "questions"; items: LeaderboardRow[]; nextCursor?: number | null; computedAt?: string | null };
export type ProfileSettings = { username?: string | null; isPublic: boolean; leaderboardHidden?: boolean };
// GET /api/me/leaderboard: bí danh của mình (và username khi hồ sơ công khai) để đánh dấu dòng "Bạn", hạng trên từng bảng.
export type BoardStanding = { period: "WEEK" | "ALL"; metric: "STREAK" | "QUESTIONS"; position: number; rank: number; value: number };
// listed: có mặt trên bảng (không ẩn, không phải OWNER/ADMIN); noticeDismissed: đã bấm "Đã hiểu"/"Ẩn tôi" ở thanh báo một lần.
export type MyLeaderboard = { alias: string; username?: string | null; hidden: boolean; listed?: boolean; noticeDismissed?: boolean; standings: BoardStanding[] };
