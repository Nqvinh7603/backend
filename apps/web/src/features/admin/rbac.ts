import type { AdminRole } from "@/features/api/client";

// Luật phân quyền chép từ Spring Boot (RbacPolicy, UserPolicy) để giao diện không bày lựa chọn chắc chắn bị từ chối.
// Server vẫn là nơi quyết; mọi lỗi server trả về vẫn hiện nguyên văn (ProblemDetail.detail).

export type Actor = { id: number; role?: string; roleRank?: number; permissions: string[] };

export const OWNER_RANK = 100;
// Rank lớn nhất server nhận cho vai trò tạo qua API (@Max(99)).
export const MAX_CUSTOM_RANK = 99;
// Hạng mặc định của vai trò hệ thống, dùng khi /api/me cũ chưa trả rank.
const SYSTEM_RANKS: Record<string, number> = { OWNER: 100, ADMIN: 80, EDITOR: 50, MEMBER: 10 };
// OWNER và MEMBER cố định hẳn; ADMIN và EDITOR chỉ OWNER sửa được quyền (hạng vẫn giữ).
const FIXED_SYSTEM_ROLES = ["OWNER", "MEMBER"];

export const KEY_PATTERN = /^[A-Z][A-Z0-9_]{1,31}$/;

// Tab của khu quản trị và quyền mở nó (bất kỳ quyền nào trong danh sách).
export const ADMIN_TABS = [
  { key: "users", permissions: ["users.read"] },
  { key: "invites", permissions: ["invites.manage"] },
  { key: "contributions", permissions: ["contributions.review"] },
  { key: "roles", permissions: ["roles.manage", "roles.assign"] },
  { key: "content", permissions: ["content.manage"] },
  { key: "newsletter", permissions: ["newsletter.send"] },
  { key: "comments", permissions: ["comments.moderate"] },
  { key: "pro", permissions: ["members.approve"] },
  { key: "alerts", permissions: ["members.approve"] },
  { key: "settings", permissions: ["settings.manage"] },
  { key: "audit", permissions: ["audit.read"] },
] as const;
// Có ít nhất một quyền này thì sidebar hiện mục Quản trị.
export const ADMIN_PERMISSIONS: string[] = [...new Set(ADMIN_TABS.flatMap((tab) => tab.permissions))];
export type AdminTab = (typeof ADMIN_TABS)[number]["key"];

export function has(actor: Actor | null | undefined, permission: string) {
  return Boolean(actor?.permissions.includes(permission));
}

export function visibleTabs(actor: Actor | null | undefined): AdminTab[] {
  return ADMIN_TABS.filter((tab) => tab.permissions.some((permission) => has(actor, permission))).map((tab) => tab.key);
}

export function rankOf(actor: Actor) {
  return actor.roleRank ?? SYSTEM_RANKS[actor.role ?? ""] ?? 0;
}

// Hạng lớn nhất người này đặt được cho vai trò: dưới hạng của mình, và không quá 99. Âm nghĩa là không đặt được.
export function maxGrantableRank(actor: Actor) {
  return Math.min(rankOf(actor) - 1, MAX_CUSTOM_RANK);
}

export function missingPermissions(actor: Actor, permissions: string[]) {
  return permissions.filter((permission) => !has(actor, permission));
}

// Vai trò đem gán cho người khác hoặc mời được: không phải OWNER, hạng dưới mình, chỉ chứa quyền mình có.
export function canAssign(actor: Actor, role: AdminRole) {
  return role.key !== "OWNER" && role.rank < rankOf(actor) && missingPermissions(actor, role.permissions).length === 0;
}

export function assignableRoles(actor: Actor, roles: AdminRole[]) {
  return byRankDesc(roles.filter((role) => canAssign(actor, role)));
}

export function byRankDesc(roles: AdminRole[]) {
  return [...roles].sort((a, b) => b.rank - a.rank || a.name.localeCompare(b.name));
}

export function isFixedSystemRole(role: AdminRole) {
  return role.system && FIXED_SYSTEM_ROLES.includes(role.key);
}

export function canEditRole(actor: Actor, role: AdminRole) {
  if (!has(actor, "roles.manage")) return false;
  if (role.system) return !isFixedSystemRole(role) && actor.role === "OWNER";
  return role.rank < rankOf(actor);
}

export function canDeleteRole(actor: Actor, role: AdminRole) {
  return has(actor, "roles.manage") && !role.system && role.rank < rankOf(actor);
}

// Đổi vai trò người dùng khác: cần roles.assign, không phải chính mình, người đó xếp dưới mình.
export function canChangeUserRole(actor: Actor, target: { id: number; roleRank: number; role: string }) {
  return has(actor, "roles.assign") && target.id !== actor.id && target.role !== "OWNER" && target.roleRank < rankOf(actor);
}

export function canChangeUserStatus(actor: Actor, target: { id: number; roleRank: number; role: string }) {
  return has(actor, "users.manage") && target.id !== actor.id && target.role !== "OWNER" && target.roleRank < rankOf(actor);
}

export type RoleDraftErrors = Partial<Record<"key" | "name" | "rank", "required" | "pattern" | "taken" | "tooHigh">>;

// Kiểm tra trước khi gửi; chỉ những lỗi chắc chắn, phần còn lại để server trả lời.
export function validateDraft(draft: { key: string; name: string; rank: number }, options: { isCreate: boolean; maxRank: number; takenKeys: string[]; rankLocked: boolean }): RoleDraftErrors {
  const errors: RoleDraftErrors = {};
  if (options.isCreate) {
    if (!draft.key) errors.key = "required";
    else if (!KEY_PATTERN.test(draft.key)) errors.key = "pattern";
    else if (options.takenKeys.includes(draft.key)) errors.key = "taken";
  }
  if (!draft.name.trim()) errors.name = "required";
  if (!options.rankLocked && (!Number.isInteger(draft.rank) || draft.rank < 0 || draft.rank > options.maxRank)) errors.rank = "tooHigh";
  return errors;
}

// Kiểm duyệt bình luận (ModerationPolicy ở API): cần comments.moderate, không phải chính mình, tác giả xếp hạng dưới mình.
export function canModerateAuthor(actor: Actor, author: { id: number; rank: number }) {
  return has(actor, "comments.moderate") && author.id !== actor.id && author.rank < rankOf(actor);
}

// Pro (ProPolicy ở API): cần members.approve, không phải chính mình, người kia xếp hạng dưới mình.
export function canManagePro(actor: Actor, user: { id: number; rank: number }) {
  return has(actor, "members.approve") && user.id !== actor.id && user.rank < rankOf(actor);
}
