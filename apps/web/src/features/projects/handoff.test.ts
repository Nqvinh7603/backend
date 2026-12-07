import { describe, expect, it } from "vitest";
import { decodeDraft, DRAFT_KEY, DRAFT_TTL_MS, saveDraft, takeDraft } from "./handoff";

function memoryStore() {
  const data = new Map<string, string>();
  return { data, getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value), removeItem: (key: string) => void data.delete(key) };
}

describe("stack hand-off from /projects/try/ to /me/projects/new/", () => {
  const now = 1_800_000_000_000;

  it("Given a detected stack, When saved and taken, Then stack and name come back once, sorted, and storage is cleared", () => {
    const session = memoryStore();
    const local = memoryStore();
    saveDraft([session, local], { stack: [{ id: "kafka" }, { id: "spring-boot", ver: "3.5.0" }], name: "order-service" }, now);
    expect(session.data.has(DRAFT_KEY)).toBe(true);
    expect(local.data.has(DRAFT_KEY)).toBe(true);
    expect(takeDraft([session, local], now + 1000)).toEqual({ stack: [{ id: "spring-boot", ver: "3.5.0" }, { id: "kafka" }], name: "order-service" });
    expect(session.data.size + local.data.size).toBe(0);
    expect(takeDraft([session, local], now + 2000)).toBeNull();
  });

  it("Given only tech codes are stored, Then no file content can travel (unknown ids and extra fields are dropped)", () => {
    const store = memoryStore();
    const sneaky = { stack: [{ id: "redis", file: "<project>…</project>" }, { id: "<project>" }], name: "x", text: "secret" } as never;
    saveDraft([store], sneaky, now);
    const raw = store.data.get(DRAFT_KEY) ?? "";
    expect(raw).not.toContain("project>");
    expect(raw).not.toContain("secret");
    expect(JSON.parse(raw).stack).toEqual([{ id: "redis" }]);
  });

  it("Given a draft older than 24 hours, Then it is ignored", () => {
    const store = memoryStore();
    saveDraft([store], { stack: [{ id: "redis" }], name: "" }, now);
    expect(takeDraft([store], now + DRAFT_TTL_MS + 1)).toBeNull();
  });

  it("Given the tab lost sessionStorage (email link opened in a new tab), Then localStorage still carries the draft", () => {
    const session = memoryStore();
    const local = memoryStore();
    saveDraft([session, local], { stack: [{ id: "redis" }], name: "" }, now);
    session.data.clear();
    expect(takeDraft([session, local], now)?.stack).toEqual([{ id: "redis" }]);
  });

  it("Given garbage or a throwing storage, Then nothing is returned and nothing throws", () => {
    expect(decodeDraft("{not json", now)).toBeNull();
    expect(decodeDraft(JSON.stringify({ v: 2, at: now, stack: [{ id: "redis" }] }), now)).toBeNull();
    expect(decodeDraft(JSON.stringify({ v: 1, at: now, stack: [] }), now)).toBeNull();
    const fail = () => {
      throw new Error("blocked");
    };
    const broken = { getItem: fail, setItem: fail, removeItem: () => undefined };
    expect(() => saveDraft([broken], { stack: [{ id: "redis" }], name: "" }, now)).not.toThrow();
    expect(takeDraft([broken], now)).toBeNull();
  });
});
