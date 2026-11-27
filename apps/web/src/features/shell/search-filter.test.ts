import { describe, expect, it } from "vitest";
import { keyOf, searchItems } from "./search-filter";

const items = [
  { title: "Giao dịch và isolation level", href: "/a/", group: "Posts" },
  { title: "Kafka consumer group", href: "/b/", group: "Posts" },
  { title: "Vì sao Kafka nhanh?", href: "/c/", group: "Questions" },
].map((item) => ({ ...item, key: keyOf(item) }));

describe("command palette filter", () => {
  it("Given no query, Then every item is listed", () => {
    expect(searchItems(items, "  ")).toHaveLength(3);
  });

  it("Given a query without diacritics, Then Vietnamese titles still match", () => {
    expect(searchItems(items, "giao dich").map((item) => item.href)).toEqual(["/a/"]);
  });

  it("Given several words, Then every word must be present, and titles starting with the first word rank first", () => {
    expect(searchItems(items, "kafka").map((item) => item.href)).toEqual(["/b/", "/c/"]);
    expect(searchItems(items, "kafka group").map((item) => item.href)).toEqual(["/b/"]);
  });

  it("Given no match, Then the result is empty", () => {
    expect(searchItems(items, "zookeeper")).toEqual([]);
  });
});
