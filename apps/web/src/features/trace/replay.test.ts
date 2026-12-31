import { describe, expect, it } from "vitest";
import { changedKeys, changes, parseTrace, replay } from "./replay";
import type { WireTrace } from "./types";

const trace: WireTrace = {
  trace: 1,
  status: "done",
  file: "Main.java",
  steps: [
    { l: 3, c: [5, 20], d: 1, m: "main()", v: [], s: [["dem", "0"]] },
    { l: 4, d: 1, n: ["a"], u: [["a", 1]], h: [{ i: 1, t: "int[]", k: "a", n: 2, e: ["3", "1"] }] },
    { l: 5, d: 1, n: ["a", "b"], u: [["b", 1]], h: [{ i: 1, t: "int[]", k: "a", n: 2, e: ["7", "1"] }] },
    { l: 9, d: 2, m: "tong()", v: [["so", 1]] },
    { l: 10, d: 2, n: ["so", "kq"], u: [["kq", "8"]] },
    { l: 10, d: 2, k: "r", r: "8" },
    { l: 6, d: 1, n: ["a", "b", "t"], u: [["t", "8"]], s: [["dem", "1"]] },
    { l: 7, d: 1, n: ["t"], o: "8\n" },
    { l: 0, d: 0, k: "e" },
  ],
};

describe("replay", () => {
  const steps = replay(trace);

  it("rebuilds the full state of every step from the deltas", () => {
    expect(steps).toHaveLength(9);
    expect(steps[2].frames).toEqual([{ name: "main()", line: 5, vars: [["a", 1], ["b", 1]] }]);
    expect(steps[0].columns).toEqual([5, 20]);
    expect(steps[2].heap[0].e).toEqual(["7", "1"]);
    // A step that names no variables keeps those of the step before it; "n" drops the ones that left scope.
    expect(steps[5].frames[1].vars).toEqual([["so", 1], ["kq", "8"]]);
    expect(steps[5].kind).toBe("return");
    expect(steps[5].returned).toBe("8");
  });

  it("opens a frame on a call, keeps the caller below it, and drops it after the return", () => {
    expect(steps[3].frames.map((frame) => frame.name)).toEqual(["main()", "tong()"]);
    expect(steps[3].frames[0]).toEqual({ name: "main()", line: 5, vars: [["a", 1], ["b", 1]] });
    expect(steps[3].opened).toBe(true);
    expect(steps[6].frames.map((frame) => frame.name)).toEqual(["main()"]);
    expect(steps[7].frames[0].vars).toEqual([["t", "8"]]);
  });

  it("only keeps objects a live variable still points at", () => {
    expect(steps[6].heap.map((object) => object.i)).toEqual([1]);
    expect(steps[7].heap).toEqual([]);
  });

  it("accumulates the output and ends on an empty stack", () => {
    expect(steps[6].out).toBe("");
    expect(steps[7].out).toBe("8\n");
    expect(steps[8]).toMatchObject({ kind: "end", line: 0, frames: [], out: "8\n" });
  });

  it("keeps the last frames when the program was stopped, and points at the failing line", () => {
    const failed = replay({ ...trace, status: "error", error: { type: "ArithmeticException", message: "/ by zero", line: 10 }, steps: [...trace.steps.slice(0, 5), { l: 0, d: 0, k: "e" }] });
    expect(failed.at(-1)).toMatchObject({ kind: "end", line: 10 });
    expect(failed.at(-1)?.frames.map((frame) => frame.name)).toEqual(["main()", "tong()"]);
  });

  it("keeps a separate stack per thread", () => {
    const threaded = replay({ ...trace, steps: [{ l: 3, d: 1, m: "main()", v: [["x", "1"]] }, { l: 8, d: 1, m: "lambda", t: "tho", v: [] }, { l: 4, d: 1, u: [["x", "2"]] }, { l: 0, d: 0, k: "e" }] });
    expect(threaded[1].frames.map((frame) => frame.name)).toEqual(["lambda"]);
    expect(threaded[2]).toMatchObject({ thread: "main", frames: [{ name: "main()", line: 4, vars: [["x", "2"]] }] });
  });
});

describe("changes", () => {
  const steps = replay(trace);

  it("names a new variable, a changed array cell and a changed static", () => {
    expect(changes(steps[0], steps[1])).toEqual([{ kind: "var", name: "a", to: 1 }]);
    expect(changes(steps[1], steps[2])).toEqual([
      { kind: "var", name: "b", to: 1 },
      { kind: "object", id: 1, type: "int[]", slot: "[0]", from: "3", to: "7" },
    ]);
    // Back in main after the call: its new variable and the static the callee changed.
    expect(changes(steps[5], steps[6])).toEqual([
      { kind: "var", name: "t", to: "8" },
      { kind: "static", name: "dem", from: "0", to: "1" },
    ]);
    expect([...changedKeys(changes(steps[1], steps[2]))]).toEqual(["v:b", "o:1:[0]"]);
  });

  it("does not call the parameters of a new frame a change", () => {
    expect(changes(steps[2], steps[3])).toEqual([]);
    expect(changes(undefined, steps[0])).toEqual([]);
  });

  it("says what was added when a list, a set or a map grows by one, and falls back to the size otherwise", () => {
    const grown = replay({
      ...trace,
      steps: [
        { l: 1, d: 1, m: "main()", v: [["ds", 2], ["dem", 3], ["co", 4]], h: [{ i: 2, t: "ArrayList", k: "l", n: 1, e: ['"an"'] }, { i: 3, t: "HashMap", k: "m", n: 0, e: [] }, { i: 4, t: "HashSet", k: "s", n: 1, e: ["1"] }] },
        { l: 2, d: 1, h: [{ i: 2, t: "ArrayList", k: "l", n: 2, e: ['"an"', '"binh"'] }, { i: 3, t: "HashMap", k: "m", n: 1, e: [['"a"', "1"]] }, { i: 4, t: "HashSet", k: "s", n: 2, e: ["2", "1"] }] },
        { l: 3, d: 1, h: [{ i: 2, t: "ArrayList", k: "l", n: 0, e: [] }] },
        { l: 0, d: 0, k: "e" },
      ],
    });
    expect(changes(grown[0], grown[1])).toEqual([
      { kind: "added", id: 2, type: "ArrayList", item: '"binh"' },
      { kind: "added", id: 3, type: "HashMap", key: '"a"', item: "1" },
      { kind: "added", id: 4, type: "HashSet", item: "2" },
    ]);
    expect(changes(grown[1], grown[2])).toEqual([{ kind: "size", id: 2, type: "ArrayList", from: 2, to: 0 }]);
    expect([...changedKeys(changes(grown[0], grown[1]))]).toEqual(["o:2", "o:3", "o:4"]);
  });

  it("does not report this appearing after the call to super()", () => {
    const built = replay({ ...trace, steps: [{ l: 1, d: 1, m: "Xe()", v: [["ten", '"a"']] }, { l: 2, d: 1, n: ["this", "ten"], u: [["this", 1]], h: [{ i: 1, t: "Xe", k: "o", f: [["ten", null]] }] }, { l: 0, d: 0, k: "e" }] });
    expect(changes(built[0], built[1])).toEqual([]);
  });
});

describe("parseTrace", () => {
  it("accepts a real trace and rejects anything that is not one", () => {
    expect(parseTrace(JSON.parse(JSON.stringify(trace)))?.steps).toHaveLength(9);
    expect(parseTrace(null)).toBeNull();
    expect(parseTrace({ ...trace, trace: 2 })).toBeNull();
    expect(parseTrace({ ...trace, status: "weird" })).toBeNull();
    expect(parseTrace({ ...trace, steps: [{ l: "1", d: 1 }] })).toBeNull();
    expect(parseTrace({ ...trace, steps: [{ l: 1, d: 1, v: [["x", { html: "<b>" }]] }] })).toBeNull();
    expect(parseTrace({ ...trace, steps: [{ l: 1, d: 1, h: [{ i: 1, t: "A", k: "zz" }] }] })).toBeNull();
    expect(parseTrace({ ...trace, steps: [{ l: 1, d: 1, c: [0, 4] }] })).toBeNull();
    expect(parseTrace({ ...trace, steps: [{ l: 1, d: 1, n: ["a", 2] }] })).toBeNull();
    expect(parseTrace({ ...trace, steps: [{ l: 1, d: 1, u: [["a"]] }] })).toBeNull();
    expect(parseTrace({ ...trace, partial: true })?.partial).toBe(true);
  });
});
