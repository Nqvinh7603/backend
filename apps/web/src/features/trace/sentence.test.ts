import { describe, expect, it } from "vitest";
import { replay } from "./replay";
import recursion from "./samples/recursion.vi.json";
import swap from "./samples/swap.vi.json";
import { sentence } from "./sentence";
import { traceStrings } from "./strings";
import type { WireTrace } from "./types";

const say = traceStrings("vi").say;
const lines = (trace: unknown) => {
  const steps = replay(trace as WireTrace);
  return steps.map((step, index) => sentence(steps[index - 1], step, say));
};

describe("sentence", () => {
  it("tells the recursion sample as calls, returns and a result", () => {
    const told = lines(recursion.trace);
    expect(told[0]).toBe("Bắt đầu chạy main. Sắp chạy dòng 10.");
    expect(told).toContain("Gọi giaiThua với n = 4. Sắp chạy dòng 3.");
    expect(told).toContain("giaiThua sắp trả về 24.");
    expect(told).toContain("Tạo biến ketQua = 24. Sắp chạy dòng 11.");
    expect(told.at(-2)).toBe("In ra màn hình: 24 Sắp chạy dòng 12.");
    expect(told.at(-1)).toBe("Chương trình kết thúc.");
  });

  it("names the array cell that changed", () => {
    const told = lines(swap.trace);
    expect(told.some((line) => /int\[\] #\d+: \[0\] đổi từ 5 thành 1\./.test(line))).toBe(true);
    // No step is left without words.
    expect(told.every((line) => line.length > 0)).toBe(true);
  });
});
