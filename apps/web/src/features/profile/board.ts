import type { BoardStanding, MyLeaderboard } from "./types";

// Một dòng bảng xếp hạng (bảng học tập hay bảng Thử thách): mọi dòng có tên và ảnh, chỉ hồ sơ công khai có username (link).
export type BoardPerson = { username?: string | null; name?: string | null; avatarUrl?: string | null; alias?: string | null };
// Thành viên đang xem: bí danh của mình, username khi hồ sơ công khai.
export type BoardViewer = { alias?: string | null; username?: string | null };

// Tên hiện trên bảng: tên đang hiện ở header; thiếu tên thì username, thiếu nữa mới "Học viên #<alias>".
export function boardName(person: BoardPerson, aliasLabel: (code: string) => string): string {
  return person.name || person.username || aliasLabel(person.alias ?? "");
}

// Dòng của chính người xem: khớp bí danh (luôn có trên mọi dòng), không thì username của hồ sơ công khai.
export function isViewer(person: BoardPerson, viewer: BoardViewer | null | undefined): boolean {
  if (!viewer) return false;
  if (person.alias && viewer.alias) return person.alias === viewer.alias;
  return Boolean(person.username) && Boolean(viewer.username) && person.username === viewer.username;
}

// Hạng của mình trên một bảng học tập (ảnh chụp gần nhất), hoặc null khi chưa có mặt.
export function standingOn(me: MyLeaderboard | null | undefined, period: "week" | "all", metric: "streak" | "questions"): BoardStanding | null {
  return me?.standings.find((entry) => entry.period === period.toUpperCase() && entry.metric === metric.toUpperCase()) ?? null;
}
