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
export type PublicProfile = { username: string; name?: string; avatarUrl?: string; joinedAt: string; stats: ProfileStats; computedAt: string };
// Hồ sơ công khai: username/name/avatarUrl. Người khác: chỉ alias (6 ký tự, API băm từ id có khoá, không lộ id hay email).
export type LeaderboardRow = { position: number; rank: number; username?: string | null; name?: string | null; avatarUrl?: string | null; alias?: string | null; value: number };
export type LeaderboardPage = { period: "week" | "all"; metric: "streak" | "questions"; items: LeaderboardRow[]; nextCursor?: number | null; computedAt?: string | null };
export type ProfileSettings = { username?: string | null; isPublic: boolean; leaderboardHidden?: boolean };
// GET /api/me/leaderboard: bí danh của mình (và username khi hồ sơ công khai) để đánh dấu dòng "Bạn", hạng trên từng bảng.
export type BoardStanding = { period: "WEEK" | "ALL"; metric: "STREAK" | "QUESTIONS"; position: number; rank: number; value: number };
export type MyLeaderboard = { alias: string; username?: string | null; hidden: boolean; standings: BoardStanding[] };
