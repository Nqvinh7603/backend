import { describe, expect, it } from "vitest";
import { emptyStore, type Store } from "./schema";
import { createSyncEngine, type Remote } from "./sync-engine";

class HttpError extends Error {
  constructor(readonly status: number) {
    super(String(status));
  }
}

// Server giả giữ một bản có version; PUT sai baseVersion thì trả 409 như Spring Boot.
function setup(server: Remote, local: Store = emptyStore()) {
  const state = { server, local, puts: [] as { baseVersion: number; data: Store }[], timers: [] as ((() => void) | null)[], failNextPut: 0 as number };
  const engine = createSyncEngine({
    fetchRemote: async () => structuredClone(state.server),
    putRemote: async (body) => {
      state.puts.push(structuredClone(body));
      if (state.failNextPut) {
        const status = state.failNextPut;
        state.failNextPut = 0;
        throw new HttpError(status);
      }
      if (body.baseVersion !== state.server.version) throw new HttpError(409);
      state.server = { version: state.server.version + 1, data: structuredClone(body.data) };
      return { version: state.server.version };
    },
    getLocal: () => state.local,
    replaceLocal: (store) => {
      state.local = store;
    },
    statusOf: (error) => (error instanceof HttpError ? error.status : undefined),
    setTimer: (callback) => state.timers.push(callback) - 1,
    clearTimer: (handle) => {
      state.timers[handle as number] = null;
    },
  });
  const settle = async () => {
    for (let i = 0; i < 10; i++) await new Promise((resolve) => setTimeout(resolve, 0));
    await engine.idle();
  };
  const runTimers = async () => {
    const timers = [...state.timers];
    state.timers.fill(null);
    for (const timer of timers) timer?.();
    await settle();
  };
  return { state, engine, settle, runTimers };
}

describe("sync engine", () => {
  it("Given a new account (version 0) and local progress, When the user signs in, Then local progress is pushed with baseVersion 0", async () => {
    const { state, engine, settle } = setup({ version: 0, data: null }, { ...emptyStore(), learned: { a: 1 } });
    engine.setUser(7);
    await settle();
    expect(state.puts).toHaveLength(1);
    expect(state.puts[0].baseVersion).toBe(0);
    expect(state.server.version).toBe(1);
    expect(engine.status()).toBe("synced");
  });

  it("Given a new account and an empty device, When the user signs in, Then nothing is pushed", async () => {
    const { state, engine, settle } = setup({ version: 0, data: null });
    engine.setUser(7);
    await settle();
    expect(state.puts).toHaveLength(0);
    expect(engine.status()).toBe("synced");
  });

  it("Given server progress the device lacks, When the user signs in, Then it is merged into local storage", async () => {
    const { state, engine, settle } = setup({ version: 3, data: { ...emptyStore(), learned: { b: 2 } } }, { ...emptyStore(), learned: { a: 1 } });
    engine.setUser(7);
    await settle();
    expect(state.local.learned).toEqual({ a: 1, b: 2 });
    expect(state.puts).toHaveLength(1);
    expect(state.puts[0].baseVersion).toBe(3);
  });

  it("Given the server already equals the device, When the user signs in, Then nothing is pushed", async () => {
    const data = { ...emptyStore(), learned: { a: 1 } };
    const { state, engine, settle } = setup({ version: 2, data: structuredClone(data) }, data);
    engine.setUser(7);
    await settle();
    expect(state.puts).toHaveLength(0);
  });

  it("Given a synced user, When several local writes happen, Then one debounced push is sent", async () => {
    const { state, engine, settle, runTimers } = setup({ version: 0, data: null });
    engine.setUser(7);
    await settle();
    state.local = { ...emptyStore(), learned: { a: 1 } };
    engine.noteLocalWrite();
    engine.noteLocalWrite();
    await runTimers();
    expect(state.puts).toHaveLength(1);
    expect(state.server.data).toEqual(state.local);
  });

  it("Given another device wrote meanwhile, When pushing gets 409, Then the engine merges the current server copy and retries once", async () => {
    const { state, engine, settle, runTimers } = setup({ version: 1, data: { ...emptyStore(), learned: { a: 1 } } }, { ...emptyStore(), learned: { a: 1 } });
    engine.setUser(7);
    await settle();
    state.server = { version: 2, data: { ...emptyStore(), learned: { a: 1, other: 5 } } };
    state.local = { ...emptyStore(), learned: { a: 1, mine: 6 } };
    engine.noteLocalWrite();
    await runTimers();
    expect(state.puts.map((put) => put.baseVersion)).toEqual([1, 2]);
    expect(state.local.learned).toEqual({ a: 1, mine: 6, other: 5 });
    expect((state.server.data as Store).learned).toEqual({ a: 1, mine: 6, other: 5 });
    expect(engine.status()).toBe("synced");
  });

  it("Given a 409 that repeats, When the retry also conflicts, Then the engine stops after one retry and reports an error", async () => {
    const { state, engine, settle, runTimers } = setup({ version: 1, data: emptyStore() });
    engine.setUser(7);
    await settle();
    state.local = { ...emptyStore(), learned: { a: 1 } };
    state.server.version = 5;
    state.failNextPut = 409;
    engine.noteLocalWrite();
    await runTimers();
    // Lần 1 bị 409 (giả), lần 2 thành công vì đã lấy version 5.
    expect(state.puts.map((put) => put.baseVersion)).toEqual([1, 5]);
    const second = setup({ version: 1, data: emptyStore() });
    second.engine.setUser(7);
    await second.settle();
    second.state.local = { ...emptyStore(), learned: { a: 1 } };
    // Server đổi version sau mỗi lần GET: lần nào gửi cũng lệch.
    const fetchCount = { n: 0 };
    const realServer = second.state.server;
    Object.defineProperty(second.state, "server", {
      get: () => ({ ...realServer, version: 10 + fetchCount.n++ }),
      set: () => {},
    });
    second.engine.noteLocalWrite();
    await second.runTimers();
    expect(second.state.puts).toHaveLength(2);
    expect(second.engine.status()).toBe("error");
  });

  it("Given a signed-out device, When local writes happen, Then nothing is sent", async () => {
    const { state, engine, runTimers } = setup({ version: 0, data: null });
    engine.setUser(null);
    engine.noteLocalWrite();
    await runTimers();
    expect(state.puts).toHaveLength(0);
    expect(engine.status()).toBe("local");
  });

  it("Given an expired session, When the pull returns 401, Then syncing stops and the device keeps working locally", async () => {
    const { engine, settle } = setup({ version: 0, data: null });
    const failing = createSyncEngine({
      fetchRemote: async () => {
        throw new HttpError(401);
      },
      putRemote: async () => ({ version: 1 }),
      getLocal: emptyStore,
      replaceLocal: () => {},
      statusOf: (error) => (error instanceof HttpError ? error.status : undefined),
    });
    failing.setUser(7);
    await settle();
    expect(failing.status()).toBe("local");
    expect(engine.status()).toBe("local");
  });
});
