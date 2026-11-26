import { describe, expect, it } from "vitest";
import robots from "./robots";
import { isGated, isIndexable } from "@/features/access/gate";

// Cộng đồng: hồ sơ công khai /u/<tên> được lập chỉ mục (riêng tư thì là 404), bảng xếp hạng thì không (đổi 15 phút một lần,
// dựng phía trình duyệt). API (kể cả /api/comments, /api/profiles, /api/leaderboard) luôn bị robots.txt chặn.
describe("community pages and search engines", () => {
  it("Given a public profile path, Then it is public and indexable", () => {
    expect(isGated("/u/chi-pham/")).toBe(false);
    expect(isIndexable("/u/chi-pham/")).toBe(true);
  });

  it("Given the leaderboard, Then it is public but not indexable", () => {
    expect(isGated("/leaderboard/")).toBe(false);
    expect(isIndexable("/leaderboard/")).toBe(false);
  });

  it("Given robots.txt, Then the whole API is disallowed and profiles are not", () => {
    const rules = robots().rules;
    const disallow = (Array.isArray(rules) ? rules[0] : rules)?.disallow ?? [];
    expect(disallow).toContain("/api/");
    expect(disallow).not.toContain("/u/");
  });
});
