import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { TRACE_FREE_PER_DAY } from "./limits";

describe("trace quota shown on the plans page", () => {
  it("is the one the API enforces", () => {
    const service = fs.readFileSync(path.resolve(process.cwd(), "../api/src/main/java/com/vinhnq/api/trace/application/TraceService.java"), "utf8");
    expect(Number(/FREE_PER_DAY = (\d+);/.exec(service)?.[1])).toBe(TRACE_FREE_PER_DAY);
  });
});
