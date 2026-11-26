import { describe, expect, it } from "vitest";
import type { AdminRole } from "../api/client";
import { ADMIN_PERMISSIONS, assignableRoles, canModerateAuthor, canChangeUserRole, canChangeUserStatus, canDeleteRole, canEditRole, maxGrantableRank, validateDraft, visibleTabs, type Actor } from "./rbac";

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
const reviewer: Actor = { id: 3, role: "REVIEWER", roleRank: 30, permissions: ["contributions.review"] };

describe("visibleTabs", () => {
  it("Given an owner, Then every tab is visible", () => {
    expect(visibleTabs(owner)).toEqual(["users", "invites", "contributions", "roles", "content", "newsletter", "settings", "audit"]);
  });
  it("Given a custom role with only contributions.review, Then only Contributions", () => {
    expect(visibleTabs(reviewer)).toEqual(["contributions"]);
  });
  it("Given roles.assign without roles.manage, Then the Roles tab is still visible (read-only)", () => {
    expect(visibleTabs({ id: 9, permissions: ["roles.assign"] })).toEqual(["roles"]);
  });
  it("Given newsletter.send only, Then only the Newsletter tab", () => {
    expect(visibleTabs({ id: 9, permissions: ["newsletter.send"] })).toEqual(["newsletter"]);
  });
  it("Given no user or no permissions, Then no tab", () => {
    expect(visibleTabs(null)).toEqual([]);
    expect(visibleTabs({ id: 9, role: "MEMBER", permissions: [] })).toEqual([]);
  });
  it("ADMIN_PERMISSIONS covers exactly the tab permissions", () => {
    expect([...ADMIN_PERMISSIONS].sort()).toEqual(["audit.read", "comments.moderate", "content.manage", "contributions.review", "invites.manage", "members.approve", "newsletter.send", "roles.assign", "roles.manage", "settings.manage", "users.read"]);
  });
});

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

  it("Given comments.moderate, Then the Comments admin tab shows", () => {
    expect(visibleTabs(editor)).toContain("comments");
    expect(ADMIN_PERMISSIONS).toContain("comments.moderate");
  });
});
