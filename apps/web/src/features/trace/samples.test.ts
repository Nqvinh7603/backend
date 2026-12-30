import { describe, expect, it } from "vitest";
import { parseTrace, replay } from "./replay";
import { samplesFor } from "./samples";
import { traceStrings } from "./strings";

// The recorded traces must still belong to the code shown next to them (rebuild: scripts/build-trace-samples.mjs).
describe("recorded samples", () => {
  for (const locale of ["vi", "en"] as const) {
    for (const sample of samplesFor(locale)) {
      it(`${sample.id} (${locale}) is a finished trace of its own code`, () => {
        const trace = parseTrace(sample.trace);
        expect(trace?.status).toBe("done");
        const lineCount = sample.code.trimEnd().split("\n").length;
        const steps = replay(trace!);
        expect(steps.length).toBeGreaterThan(5);
        expect(steps.every((step) => step.line >= 0 && step.line <= lineCount)).toBe(true);
        expect(steps.at(-1)?.out.length).toBeGreaterThan(0);
        expect(traceStrings(locale).sampleNames[sample.id]).toBeTruthy();
      });
    }
  }
});
