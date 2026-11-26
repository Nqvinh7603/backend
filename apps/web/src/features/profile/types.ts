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
export type LeaderboardRow = { position: number; rank: number; username: string; name?: string; avatarUrl?: string; value: number };
export type LeaderboardPage = { period: "week" | "all"; metric: "streak" | "questions"; items: LeaderboardRow[]; nextCursor?: number | null; computedAt?: string | null };
export type ProfileSettings = { username?: string | null; isPublic: boolean };
