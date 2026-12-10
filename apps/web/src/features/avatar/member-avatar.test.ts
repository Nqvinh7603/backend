import { describe, expect, it } from "vitest";
import { STAGE_THEMES } from "@/features/posts/covers";
import { AVATAR_COLORS, avatarColor, avatarInitial } from "./member-avatar";

describe("avatarInitial", () => {
  it.each([
    ["Nguyễn Mậu Thành", "T"],
    ["Trần Minh Anh", "A"],
    ["Đỗ Đức Đạt", "Đ"],
    ["Võ Thị Ánh", "Á"],
    ["Ngô Thanh Ý", "Ý"],
    ["  phạm   thu   hà  ", "H"],
    ["nguyễn văn đạt", "Đ"],
    ["dev.tuan92", "D"],
    ["Bùi (Quốc) \"Khánh\"", "K"],
  ])("given name of %j is %s", (name, initial) => {
    expect(avatarInitial(name)).toBe(initial);
  });

  it("keeps the mark when the name arrives decomposed (NFD)", () => {
    expect(avatarInitial("Võ Thị Ánh".normalize("NFD"))).toBe("Á");
    expect(avatarInitial("Ngô Thanh Ý".normalize("NFD"))).toBe("Ý");
  });

  it("falls back to an earlier word when the last word has no letter", () => {
    expect(avatarInitial("Lê Hoàng Bảo 🚀")).toBe("L");
  });

  it.each([
    [undefined, "thanh.nguyen@gmail.com", "T"],
    [null, "123dev@steelreed.com", "1"],
    ["", "đạt@example.vn", "Đ"],
    ["   ", "_x.mail@example.com", "X"],
    ["🙂", "an@example.com", "A"],
  ])("uses the email %#: name %j, email %s → %s", (name, email, initial) => {
    expect(avatarInitial(name, email)).toBe(initial);
  });

  it.each([[undefined], [null], [""], ["   "], ["🙂 —"]])("shows ? when there is nothing to read (%j)", (name) => {
    expect(avatarInitial(name)).toBe("?");
    expect(avatarInitial(name, "")).toBe("?");
    expect(avatarInitial(name, "@example.com")).toBe("?");
  });
});

// WCAG 2.x relative luminance / contrast.
function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrastWithWhite = (hex: string) => 1.05 / (luminance(hex) + 0.05);

describe("avatarColor", () => {
  it("uses the eight roadmap stage colours", () => {
    expect(AVATAR_COLORS).toHaveLength(8);
    expect(AVATAR_COLORS).toEqual(Object.values(STAGE_THEMES).map((theme) => theme.bg));
  });

  it.each(AVATAR_COLORS.map((c) => [c]))("%s reaches 4.5:1 against white text", (color) => {
    expect(contrastWithWhite(color)).toBeGreaterThanOrEqual(4.5);
  });

  it("is deterministic per user id", () => {
    for (const id of [1, 42, 1042, "u_1187", "abc"]) {
      const first = avatarColor(id);
      expect(AVATAR_COLORS).toContain(first);
      expect(avatarColor(id)).toBe(first);
      expect(avatarColor(String(id))).toBe(first);
    }
  });

  it("pins known ids so the colour never shifts between releases", () => {
    expect([1, 2, 3, 1042].map((id) => avatarColor(id))).toMatchInlineSnapshot(`
      [
        "#3f6212",
        "#1f2937",
        "#b91c1c",
        "#1e3a8a",
      ]
    `);
  });

  it("spreads users over every colour", () => {
    const used = new Set(Array.from({ length: 200 }, (_, i) => avatarColor(i + 1)));
    expect(used.size).toBe(8);
  });

  it("still returns a colour without an id", () => {
    expect(AVATAR_COLORS).toContain(avatarColor(undefined));
    expect(AVATAR_COLORS).toContain(avatarColor(null));
  });
});
