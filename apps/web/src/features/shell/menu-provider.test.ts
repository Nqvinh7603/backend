import { describe, expect, it } from "vitest";
import { parseMenu } from "./menu-provider";

describe("parseMenu (GET /api/menu)", () => {
  it("Given a valid body, Then its items in order", () => {
    const body = { items: [{ key: "today", group: "main", path: "/", labelVi: "Hôm nay", labelEn: "Today", icon: "sun", audience: "EVERYONE" }] };
    expect(parseMenu(body)?.map((item) => item.key)).toEqual(["today"]);
  });

  it("Given an error body, an empty list or rows of an unknown group, Then null so the static menu stays", () => {
    expect(parseMenu(null)).toBeNull();
    expect(parseMenu({ detail: "boom" })).toBeNull();
    expect(parseMenu({ items: [] })).toBeNull();
    expect(parseMenu({ items: [{ key: "x", group: "admin", path: "/x/" }] })).toBeNull();
  });
});
