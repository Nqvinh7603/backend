import { describe, expect, it } from "vitest";
import { rowAccess, type ContentRow } from "./content-types";

const row = (extra: Partial<ContentRow>): ContentRow => ({ type: "question", slug: "q", group: "jvm", groupLabel: "JVM", frontmatter: { featured: false }, languages: {}, ...extra });

describe("rowAccess", () => {
  it("Given frontmatter free and no override, Then free, not overridden", () => {
    expect(rowAccess(row({ frontmatter: { featured: false, access: "free" } }))).toEqual({ fm: "free", override: null, effective: "free", isOverridden: false });
  });
  it("Given an override in the shared status row, Then it wins", () => {
    expect(rowAccess(row({ frontmatter: { featured: false, access: "free" }, shared: { lang: "*", access: "pro" } }))).toMatchObject({ effective: "pro", isOverridden: true });
  });
  it("Given flat API fields, Then they are used as-is", () => {
    expect(rowAccess(row({ fmAccess: "pro", access: "free", effectiveAccess: "free" }))).toEqual({ fm: "pro", override: "free", effective: "free", isOverridden: true });
  });
  it("Given no access anywhere, Then Pro (fail closed)", () => {
    expect(rowAccess(row({})).effective).toBe("pro");
  });
});
