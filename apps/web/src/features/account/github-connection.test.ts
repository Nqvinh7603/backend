import { describe, expect, it } from "vitest";
import { connectOutcome, githubConnectionStrings } from "./github-connection-strings";

describe("Connect GitHub outcome (?connect= from the API)", () => {
  it("Given a known outcome, Then it is shown; unknown or missing, Then nothing", () => {
    expect(connectOutcome("linked")).toBe("linked");
    expect(connectOutcome("taken")).toBe("taken");
    expect(connectOutcome("already")).toBe("already");
    expect(connectOutcome("failed")).toBe("failed");
    expect(connectOutcome("<script>")).toBeNull();
    expect(connectOutcome(null)).toBeNull();
  });

  it("Given both locales, Then every outcome has a sentence", () => {
    for (const locale of ["vi", "en"] as const) {
      const text = githubConnectionStrings(locale);
      expect(Object.keys(text.outcomes).sort()).toEqual(["already", "failed", "linked", "taken"]);
    }
    expect(githubConnectionStrings("vi").title).toBe("Kết nối GitHub");
  });
});
