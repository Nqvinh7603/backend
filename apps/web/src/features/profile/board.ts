import type { BoardStanding, MyLeaderboard } from "./types";

// Một dòng bảng xếp hạng (bảng học tập hay bảng Thử thách): hồ sơ công khai có username, người khác chỉ có alias.
export type BoardPerson = { username?: string | null; name?: string | null; avatarUrl?: string | null; alias?: string | null };
// Thành viên đang xem: bí danh của mình, username khi hồ sơ công khai.
export type BoardViewer = { alias?: string | null; username?: string | null };

// Tên hiện trên bảng: tên (hoặc username) của hồ sơ công khai, không thì "Học viên #<alias>".
export function boardName(person: BoardPerson, aliasLabel: (code: string) => string): string {
  if (person.username) return person.name || person.username;
  return aliasLabel(person.alias ?? "");
}

// Dòng của chính người xem: khớp username khi dòng có tên, khớp bí danh khi dòng ẩn danh.
export function isViewer(person: BoardPerson, viewer: BoardViewer | null | undefined): boolean {
  if (!viewer) return false;
  if (person.username) return Boolean(viewer.username) && person.username === viewer.username;
  return Boolean(person.alias) && person.alias === viewer.alias;
}

// Hạng của mình trên một bảng học tập (ảnh chụp gần nhất), hoặc null khi chưa có mặt.
export function standingOn(me: MyLeaderboard | null | undefined, period: "week" | "all", metric: "streak" | "questions"): BoardStanding | null {
  return me?.standings.find((entry) => entry.period === period.toUpperCase() && entry.metric === metric.toUpperCase()) ?? null;
}
