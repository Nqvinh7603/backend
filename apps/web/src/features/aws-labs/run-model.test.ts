import { describe, expect, it } from "vitest";
import { BOOT_MS, IDLE, awsPollDelay, errorFrom, isBusy, reduceRun, runProgress, runSteps, type RunState } from "./run-model";
import type { AwsRun } from "./types";

const run = (patch: Partial<AwsRun>): AwsRun => ({ id: "r1", lab: "s3-versioning", phase: "QUEUED", position: 0, etaSeconds: 15, solutionUnlocked: false, ...patch });
const result = { passed: true, checks: [{ id: "bucket", passed: true }], scriptExit: 0, timedOut: false, outputExceeded: false, output: "", bootMs: 900, scriptMs: 3000 };

describe("AWS lab run state machine", () => {
  it("given idle, when Run is pressed, then it is sending and busy", () => {
    const state = reduceRun(IDLE, { type: "start" });
    expect(state.status).toBe("starting");
    expect(isBusy(state)).toBe(true);
    expect(runProgress(state, 0)).toEqual({ kind: "sending" });
  });

  it("given a queued answer, then it shows the position and the estimate, every step still pending", () => {
    const state = reduceRun({ status: "starting" }, { type: "received", run: run({ phase: "QUEUED", position: 2, etaSeconds: 45 }), now: 1000 });
    expect(runProgress(state, 1000)).toEqual({ kind: "queued", position: 2, etaSeconds: 45 });
    expect(runSteps(state, 1000).map((s) => s.status)).toEqual(["pending", "pending", "pending"]);
  });

  it("given running, then booting the emulator first, then running the script after BOOT_MS", () => {
    const state = reduceRun({ status: "starting" }, { type: "received", run: run({ phase: "RUNNING" }), now: 10_000 });
    expect(runProgress(state, 10_500)).toEqual({ kind: "boot" });
    expect(runSteps(state, 10_500).map((s) => s.status)).toEqual(["active", "pending", "pending"]);
    expect(runProgress(state, 10_000 + BOOT_MS)).toEqual({ kind: "running" });
    expect(runSteps(state, 10_000 + BOOT_MS).map((s) => s.status)).toEqual(["done", "active", "pending"]);
  });

  it("given running polled again, then the clock keeps the first start (no restart of the boot step)", () => {
    const first = reduceRun({ status: "starting" }, { type: "received", run: run({ phase: "RUNNING" }), now: 10_000 });
    const again = reduceRun(first, { type: "received", run: run({ phase: "RUNNING" }), now: 14_000 });
    expect(again.status === "running" && again.startedAt).toBe(10_000);
  });

  it("given a graded answer, then done, every step done, not busy", () => {
    const state = reduceRun({ status: "running", run: run({ phase: "RUNNING" }), startedAt: 0 }, { type: "received", run: run({ phase: "DONE", result }), now: 9000 });
    expect(state.status).toBe("done");
    expect(isBusy(state)).toBe(false);
    expect(runSteps(state, 9000).map((s) => s.status)).toEqual(["done", "done", "done"]);
    expect(runProgress(state, 9000)).toBeNull();
  });

  it("given the runner failed the job, then a run error with its detail and the run step failed", () => {
    const state = reduceRun({ status: "queued", run: run({}) }, { type: "received", run: run({ phase: "FAILED", error: "runner lost" }), now: 0 });
    expect(state).toEqual({ status: "failed", error: { kind: "run", detail: "runner lost" } });
    expect(runSteps(state, 0).map((s) => s.status)).toEqual(["done", "failed", "pending"]);
  });

  it("given DONE without a result, then it is treated as a failed run, never as passed", () => {
    expect(reduceRun(IDLE, { type: "received", run: run({ phase: "DONE", result: null }), now: 0 }).status).toBe("failed");
  });

  it("maps API errors: 429 waits Retry-After, 503 is offline, 403 pro_required asks for Pro, anything else is generic", () => {
    expect(errorFrom(429, "busy", 12)).toEqual({ kind: "rate", seconds: 12 });
    expect(errorFrom(429, undefined, undefined)).toEqual({ kind: "rate", seconds: 10 });
    expect(errorFrom(503, "runner_unavailable", undefined)).toEqual({ kind: "offline" });
    expect(errorFrom(403, "pro_required", undefined)).toEqual({ kind: "pro" });
    expect(errorFrom(400, undefined, undefined, "script is empty")).toEqual({ kind: "error", detail: "script is empty" });
  });

  it("given an error, when reset, then idle again", () => {
    const failed: RunState = { status: "failed", error: { kind: "offline" } };
    expect(reduceRun(failed, { type: "reset" })).toEqual(IDLE);
    expect(reduceRun(failed, { type: "start" }).status).toBe("starting");
  });

  it("polls quickly at first and backs off to 2.5 s", () => {
    expect(awsPollDelay(0)).toBe(700);
    expect(awsPollDelay(3)).toBe(1300);
    expect(awsPollDelay(100)).toBe(2500);
  });
});
