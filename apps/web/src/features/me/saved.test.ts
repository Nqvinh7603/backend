import { describe, expect, it } from "vitest";
import { emptyStore, type Store } from "../progress/schema";
import { isSaved, listSaved, savedKey } from "./saved";

const store = (saved: Store["saved"]): Store => ({ ...emptyStore(), saved });

describe("saved items", () => {
  it("Given saved posts and questions, When listed, Then newest come first and unsaved ones are left out", () => {
    const list = listSaved(store({ "post:a": { at: 1 }, "question:q1": { at: 3 }, "post:b": { at: 2, off: true } }));
    expect(list).toEqual([
      { kind: "question", id: "q1", at: 3 },
      { kind: "post", id: "a", at: 1 },
    ]);
  });

  it("Given malformed or unknown keys, When listed, Then they are ignored", () => {
    expect(listSaved(store({ junk: { at: 1 }, "lab:x": { at: 2 }, "post:": { at: 3 } }))).toEqual([]);
  });

  it("Given a tombstone, When checked, Then it is not saved; a live mark is", () => {
    const value = store({ [savedKey("post", "a")]: { at: 1, off: true }, [savedKey("question", "q")]: { at: 1 } });
    expect(isSaved(value, "post:a")).toBe(false);
    expect(isSaved(value, "question:q")).toBe(true);
    expect(isSaved(emptyStore(), "post:a")).toBe(false);
  });
});
