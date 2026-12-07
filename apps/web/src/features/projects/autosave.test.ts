import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAutosave, type SaveState } from "./autosave";

class HttpError extends Error {
  constructor(readonly status: number) {
    super(String(status));
  }
}

function setup(save: (base: number, value: string) => Promise<{ version: number }>) {
  const states: SaveState[] = [];
  const autosave = createAutosave<string>({ version: 1, save, onState: (state) => states.push(state), statusOf: (error) => (error instanceof HttpError ? error.status : undefined), delayMs: 800, retryMs: 5000 });
  return { autosave, states };
}

describe("autosave", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("Given quick typing, When 800 ms pass, Then one save with the latest value and the current version", async () => {
    const save = vi.fn(async (base: number) => ({ version: base + 1 }));
    const { autosave, states } = setup(save);
    autosave.edit("a");
    autosave.edit("ab");
    await vi.advanceTimersByTimeAsync(799);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledExactlyOnceWith(1, "ab");
    expect(states.at(-1)).toBe("saved");
    expect(autosave.version).toBe(2);
  });

  it("Given an edit while saving, Then the newer value is saved right after with the new version", async () => {
    let release: (() => void) | undefined;
    const save = vi.fn((base: number) => new Promise<{ version: number }>((resolve) => (release = () => resolve({ version: base + 1 }))));
    const { autosave } = setup(save);
    autosave.edit("one");
    await vi.advanceTimersByTimeAsync(800);
    autosave.edit("two");
    await vi.advanceTimersByTimeAsync(800);
    expect(save).toHaveBeenCalledTimes(1);
    release?.();
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenLastCalledWith(2, "two");
  });

  it("Given a 409, Then saving stops with 'conflict' until reset", async () => {
    const save = vi.fn(async () => {
      throw new HttpError(409);
    });
    const { autosave, states } = setup(save);
    autosave.edit("x");
    await vi.advanceTimersByTimeAsync(800);
    expect(states.at(-1)).toBe("conflict");
    autosave.edit("y");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(save).toHaveBeenCalledTimes(1);
    autosave.reset(7);
    expect(autosave.version).toBe(7);
    expect(states.at(-1)).toBe("saved");
  });

  it("Given a network error, Then it retries after 5 s; a 403 stops with 'readonly'", async () => {
    let calls = 0;
    const save = vi.fn(async (base: number) => {
      calls += 1;
      if (calls === 1) throw new TypeError("offline");
      return { version: base + 1 };
    });
    const { autosave, states } = setup(save);
    autosave.edit("x");
    await vi.advanceTimersByTimeAsync(800);
    expect(states.at(-1)).toBe("error");
    await vi.advanceTimersByTimeAsync(5000);
    expect(states.at(-1)).toBe("saved");

    const readonly = setup(async () => {
      throw new HttpError(403);
    });
    readonly.autosave.edit("x");
    await vi.advanceTimersByTimeAsync(800);
    expect(readonly.states.at(-1)).toBe("readonly");
  });

  it("flush saves the pending edit immediately", async () => {
    const save = vi.fn(async (base: number) => ({ version: base + 1 }));
    const { autosave } = setup(save);
    autosave.edit("x");
    await autosave.flush();
    expect(save).toHaveBeenCalledOnce();
  });
});
