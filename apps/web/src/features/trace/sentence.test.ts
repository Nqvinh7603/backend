import { describe, expect, it } from "vitest";
import { plain } from "./parts";
import { replay } from "./replay";
import loop from "./samples/loop.vi.json";
import map from "./samples/map.vi.json";
import recursion from "./samples/recursion.vi.json";
import swap from "./samples/swap.vi.json";
import { fragment, sentence } from "./sentence";
import { traceStrings } from "./strings";
import type { WireTrace } from "./types";

const say = traceStrings("vi").say;
const told = (sample: { code: string; trace: unknown }, strings = say) => {
  const steps = replay(sample.trace as WireTrace);
  const lines = sample.code.split("\n");
  return steps.map((step, index) => plain(sentence(steps[index - 1], step, strings, lines)));
};

describe("sentence", () => {
  it("tells the recursion sample as calls, returns and a result", () => {
    const lines = told(recursion);
    expect(lines[0]).toBe("Bắt đầu chạy main(). Sắp chạy dòng 10.");
    expect(lines).toContain("Gọi giaiThua() với n = 4. Sắp chạy n <= 1 ở dòng 3.");
    expect(lines).toContain("giaiThua() sắp trả về 24.");
    expect(lines).toContain("Tạo biến ketQua = 24. Sắp chạy dòng 11.");
    expect(lines.at(-2)).toBe("In ra màn hình: 24. Sắp chạy dòng 12.");
    expect(lines.at(-1)).toBe("Chương trình kết thúc.");
  });

  it("says which part of a loop header runs next", () => {
    const lines = told(loop);
    expect(lines.slice(0, 6)).toEqual([
      "Bắt đầu chạy main(). Sắp chạy dòng 3.",
      "Tạo biến tong = 0. Sắp chạy int i = 1 ở dòng 4.",
      "Tạo biến i = 1. Sắp chạy i <= 4 ở dòng 4.",
      "Sắp chạy dòng 5.",
      "tong đổi từ 0 thành 1. Sắp chạy i++ ở dòng 4.",
      "i đổi từ 1 thành 2. Sắp chạy i <= 4 ở dòng 4.",
    ]);
  });

  it("names the array cell that changed and what was added to a collection", () => {
    expect(told(swap).some((line) => /^int\[\] #\d+: \[0\] đổi từ 5 thành 1\./.test(line))).toBe(true);
    const counted = told(map);
    expect(counted).toContain('Thêm "java" vào ArrayList #3. Sắp chạy dòng 13.');
    expect(counted.some((line) => line.startsWith('Thêm "java" = 1 vào HashMap #2.'))).toBe(true);
    expect(counted.some((line) => line.startsWith('HashMap #2: "java" đổi từ 1 thành 2.'))).toBe(true);
    // No step is left without words, in either language.
    expect(counted.every((line) => line.length > 0)).toBe(true);
    expect(told(map, traceStrings("en").say).every((line) => line.length > 0)).toBe(true);
  });

  it("keeps code fragments apart from the words around them", () => {
    const steps = replay(loop.trace as WireTrace);
    const parts = sentence(steps[0], steps[1], say, loop.code.split("\n"));
    expect(parts).toEqual(["Tạo biến ", { code: "tong = 0" }, ".", " ", "Sắp chạy ", { code: "int i = 1" }, " ở dòng 4."]);
  });
});

describe("fragment", () => {
  const step = (line: number, columns?: [number, number]) => ({ line, columns, kind: "line" as const, thread: "main", frames: [], statics: [], heap: [], out: "", printed: "", opened: false });

  it("returns the part only when it is less than the whole line", () => {
    const lines = ["for (int i = 0; i < 3; i++) tong += i;", "  int a = 1;"];
    expect(fragment(lines, step(1, [17, 22]))).toBe("i < 3");
    expect(fragment(lines, step(1, [29, 39]))).toBe("tong += i");
    expect(fragment(lines, step(2, [3, 13]))).toBeUndefined();
    expect(fragment(lines, step(2))).toBeUndefined();
    expect(fragment(lines, step(9, [1, 5]))).toBeUndefined();
  });
});
