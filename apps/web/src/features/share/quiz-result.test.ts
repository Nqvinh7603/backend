import { describe, expect, it } from "vitest";
import { formatQuizResult, parseQuizResult } from "./quiz-result";

describe("parseQuizResult", () => {
  it("Given a well-formed result for a real group, When parsed, Then it round-trips", () => {
    const result = { right: 18, total: 20, area: "spring" };
    expect(parseQuizResult(formatQuizResult(result))).toEqual(result);
    expect(parseQuizResult("0-1-all")).toEqual({ right: 0, total: 1, area: "all" });
  });

  it("Given more right answers than questions, zero questions or too many, When parsed, Then it is rejected", () => {
    expect(parseQuizResult("21-20-spring")).toBeNull();
    expect(parseQuizResult("0-0-all")).toBeNull();
    expect(parseQuizResult("1-1001-all")).toBeNull();
  });

  it("Given an unknown group or free text, When parsed, Then it is rejected (no arbitrary text on the share image)", () => {
    for (const value of ["18-20-hacked", "18-20-Spring", "18-20-all<script>", "a-b-all", "18-20", ""]) expect(parseQuizResult(value), value).toBeNull();
  });
});
