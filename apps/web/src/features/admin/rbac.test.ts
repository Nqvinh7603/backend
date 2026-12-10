import { describe, expect, it } from "vitest";
import type { AdminRole } from "../api/client";
import { permissionGroups } from "./roles-panel";
import { assignableRoles, canModerateAuthor, canChangeUserRole, canChangeUserStatus, canDeleteRole, canEditRole, canToggle, canViewPersonDetail, maxGrantableRank, toggled, validateDraft, type Actor } from "./rbac";

const ALL = ["users.read", "users.manage", "roles.assign", "roles.manage", "invites.manage", "contributions.review", "settings.manage", "audit.read", "content.edit", "analytics.read", "newsletter.send", "content.manage"];
const role = (key: string, rank: number, permissions: string[], system = true, members = 0): AdminRole => ({ id: rank, key, name: key, rank, system, permissions, members });
const roles = [
  role("OWNER", 100, ALL),
  role("ADMIN", 80, ALL.filter((p) => p !== "roles.manage")),
  role("EDITOR", 50, ["contributions.review"]),
  role("REVIEWER", 30, ["contributions.review"], false, 2),
  role("MEMBER", 10, []),
];
const owner: Actor = { id: 1, role: "OWNER", roleRank: 100, permissions: ALL };
const admin: Actor = { id: 2, role: "ADMIN", roleRank: 80, permissions: roles[1].permissions };

describe("assignableRoles", () => {
  it("Given an admin, Then neither OWNER nor ADMIN can be picked", () => {
    expect(assignableRoles(admin, roles).map((r) => r.key)).toEqual(["EDITOR", "REVIEWER", "MEMBER"]);
  });
  it("Given an owner, Then everything but OWNER, highest rank first", () => {
    expect(assignableRoles(owner, roles).map((r) => r.key)).toEqual(["ADMIN", "EDITOR", "REVIEWER", "MEMBER"]);
  });
  it("Given a lower role holding a permission the actor lacks, Then it is not assignable", () => {
    const actor: Actor = { id: 5, roleRank: 60, permissions: ["roles.assign"] };
    expect(assignableRoles(actor, roles).map((r) => r.key)).toEqual(["MEMBER"]);
  });
  it("Falls back to the system rank when /api/me has no rank", () => {
    expect(assignableRoles({ ...admin, roleRank: undefined }, roles).map((r) => r.key)).toEqual(["EDITOR", "REVIEWER", "MEMBER"]);
  });
});

describe("role editing", () => {
  it("OWNER and MEMBER are never editable; ADMIN/EDITOR only by the owner", () => {
    expect(canEditRole(owner, roles[0])).toBe(false);
    expect(canEditRole(owner, roles[4])).toBe(false);
    expect(canEditRole(owner, roles[1])).toBe(true);
    const manager: Actor = { ...admin, permissions: [...admin.permissions, "roles.manage"] };
    expect(canEditRole(manager, roles[2])).toBe(false);
    expect(canEditRole(manager, roles[3])).toBe(true);
  });
  it("Without roles.manage nothing is editable or deletable", () => {
    expect(canEditRole(admin, roles[3])).toBe(false);
    expect(canDeleteRole(admin, roles[3])).toBe(false);
  });
  it("System roles cannot be deleted; custom roles below the actor can", () => {
    expect(canDeleteRole(owner, roles[2])).toBe(false);
    expect(canDeleteRole(owner, roles[3])).toBe(true);
  });
  it("Rank is capped below the actor's rank and at 99", () => {
    expect(maxGrantableRank(owner)).toBe(99);
    expect(maxGrantableRank(admin)).toBe(79);
  });
});

describe("user changes", () => {
  const target = { id: 7, role: "EDITOR", roleRank: 50 };
  it("Can't change yourself, an OWNER, or someone at or above your rank", () => {
    expect(canChangeUserRole(admin, { ...target, id: admin.id })).toBe(false);
    expect(canChangeUserRole(owner, { id: 8, role: "OWNER", roleRank: 100 })).toBe(false);
    expect(canChangeUserRole(admin, { id: 8, role: "ADMIN", roleRank: 80 })).toBe(false);
    expect(canChangeUserRole(admin, target)).toBe(true);
  });
  it("Role needs roles.assign, status needs users.manage", () => {
    const readOnly: Actor = { id: 4, roleRank: 80, permissions: ["users.read"] };
    expect(canChangeUserRole(readOnly, target)).toBe(false);
    expect(canChangeUserStatus(readOnly, target)).toBe(false);
    expect(canChangeUserStatus(admin, target)).toBe(true);
  });
});

describe("validateDraft", () => {
  const options = { isCreate: true, maxRank: 79, takenKeys: ["EDITOR"], rankLocked: false };
  it("Accepts a valid custom role", () => {
    expect(validateDraft({ key: "REVIEWER_2", name: "Reviewer", rank: 30 }, options)).toEqual({});
  });
  it("Rejects bad keys, taken keys, empty names and ranks above the cap", () => {
    expect(validateDraft({ key: "", name: "", rank: 80 }, options)).toEqual({ key: "required", name: "required", rank: "tooHigh" });
    expect(validateDraft({ key: "1ABC", name: "x", rank: 1 }, options).key).toBe("pattern");
    expect(validateDraft({ key: "A", name: "x", rank: 1 }, options).key).toBe("pattern");
    expect(validateDraft({ key: "EDITOR", name: "x", rank: 1 }, options).key).toBe("taken");
    expect(validateDraft({ key: "OK", name: "x", rank: Number.NaN }, options).rank).toBe("tooHigh");
  });
  it("Ignores the key on edit and the rank when locked", () => {
    expect(validateDraft({ key: "", name: "Admin", rank: 80 }, { ...options, isCreate: false, rankLocked: true })).toEqual({});
  });
});

describe("comment moderation (mirrors ModerationPolicy)", () => {
  const editor = { id: 5, role: "EDITOR", roleRank: 50, permissions: ["comments.moderate"] };
  it("Given an editor, Then only authors ranked below them and never themselves", () => {
    expect(canModerateAuthor(editor, { id: 9, rank: 10 })).toBe(true);
    expect(canModerateAuthor(editor, { id: 9, rank: 50 })).toBe(false);
    expect(canModerateAuthor(editor, { id: 9, rank: 80 })).toBe(false);
    expect(canModerateAuthor(editor, { id: 5, rank: 10 })).toBe(false);
    expect(canModerateAuthor({ ...editor, permissions: [] }, { id: 9, rank: 10 })).toBe(false);
  });
});

describe("role × permission matrix", () => {
  const owner: Actor = { id: 1, role: "OWNER", roleRank: 100, permissions: [...ALL, "users.detail"] };
  const admin: Actor = { id: 2, role: "ADMIN", roleRank: 80, permissions: ["roles.manage", "users.read"] };
  const reviewer = role("REVIEWER", 30, ["contributions.review"], false);

  it("Given the owner, Then system roles below OWNER are editable but OWNER, MEMBER and owner-only permissions are locked", () => {
    expect(canToggle(owner, role("ADMIN", 80, []), { key: "users.read" })).toBe(true);
    expect(canToggle(owner, role("OWNER", 100, ALL), { key: "users.read" })).toBe(false);
    expect(canToggle(owner, role("MEMBER", 10, []), { key: "users.read" })).toBe(false);
    expect(canToggle(owner, reviewer, { key: "users.detail", ownerOnly: true })).toBe(false);
  });

  it("Given an admin, Then only custom roles below them and only permissions they hold", () => {
    expect(canToggle(admin, reviewer, { key: "users.read" })).toBe(true);
    expect(canToggle(admin, reviewer, { key: "audit.read" })).toBe(false);
    expect(canToggle(admin, role("ADMIN", 80, []), { key: "users.read" })).toBe(false);
  });

  it("Toggling adds or removes one key and keeps the list sorted", () => {
    expect(toggled(["b", "c"], "a", true)).toEqual(["a", "b", "c"]);
    expect(toggled(["a", "b"], "a", false)).toEqual(["b"]);
  });

  it("Rows are grouped by area in the API's order", () => {
    const groups = permissionGroups([{ key: "audit.read", description: "", area: "ACCESS" }, { key: "users.read", description: "", area: "PEOPLE" }, { key: "x", description: "" }]);
    expect(groups.map(([area]) => area)).toEqual(["PEOPLE", "ACCESS", "SYSTEM"]);
  });

  it("Person detail needs users.detail (owner-only), not the role name", () => {
    expect(canViewPersonDetail(owner)).toBe(true);
    expect(canViewPersonDetail({ id: 3, role: "OWNER", permissions: [] })).toBe(false);
  });
});
