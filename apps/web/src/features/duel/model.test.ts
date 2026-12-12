import { describe, expect, it } from "vitest";
import { duelReducer, duelRoomPath, duelShareUrl, initialDuelState, isDuelCode, myPick, outcome, playerName, reconnectDelay, remainingMs, socketUrl, type DuelState, type DuelView } from "./model";

function room(overrides: Partial<DuelView> = {}): DuelView {
  return {
    code: "abc234",
    phase: "QUESTION",
    topic: null,
    level: null,
    total: 5,
    index: 0,
    phaseEndsAt: 20_000,
    serverNow: 10_000,
    expiresAt: 999_999,
    you: 0,
    players: [
      { seat: 0, name: "An", alias: "AAAAAA", score: 0, correct: 0, answered: false, connected: true },
      { seat: 1, name: null, alias: "BBBBBB", score: 0, correct: 0, answered: false, connected: true },
    ],
    question: { index: 0, slug: "q0", topic: "jvm", order: [3, 2, 0, 1], myPick: null },
    rounds: [],
    winner: null,
    reason: null,
    nextCode: null,
    rematchSeat: null,
    reserved: false,
    ...overrides,
  };
}

const withRoom = (view: DuelView, receivedAt = 9_000): DuelState => duelReducer(initialDuelState, { type: "message", message: { t: "state", room: view }, receivedAt });

describe("duelReducer", () => {
  it("Given a state message, then the clock offset follows the server and the countdown uses it", () => {
    const state = withRoom(room());
    expect(state.offset).toBe(1_000);
    expect(remainingMs(state, 9_000)).toBe(10_000);
    expect(remainingMs(state, 30_000)).toBe(0);
  });

  it("Given a pick, when the server has not confirmed yet, then it shows as mine and a second pick is ignored", () => {
    let state = withRoom(room());
    state = duelReducer(state, { type: "select", q: 0, shown: 2 });
    expect(myPick(state)).toBe(2);
    state = duelReducer(state, { type: "select", q: 0, shown: 3 });
    expect(myPick(state)).toBe(2);
  });

  it("Given a pick refused as late, then the pick is dropped and the refusal kept", () => {
    let state = duelReducer(withRoom(room()), { type: "select", q: 0, shown: 1 });
    state = duelReducer(state, { type: "message", message: { t: "ack", q: 0, result: "LATE" }, receivedAt: 0 });
    expect(myPick(state)).toBeNull();
    expect(state.rejected).toEqual({ q: 0, result: "LATE" });
  });

  it("Given a newer question, when an older state arrives late, then it is ignored", () => {
    let state = withRoom(room({ index: 1, question: { index: 1, slug: "q1", topic: "jvm", order: [0, 1, 2, 3], myPick: null } }));
    state = duelReducer(state, { type: "message", message: { t: "state", room: room({ phase: "REVEAL" }) }, receivedAt: 0 });
    expect(state.room?.index).toBe(1);
    expect(state.room?.phase).toBe("QUESTION");
  });

  it("Given the next question, then the pending pick of the previous one is cleared", () => {
    let state = duelReducer(withRoom(room()), { type: "select", q: 0, shown: 1 });
    state = duelReducer(state, { type: "message", message: { t: "state", room: room({ index: 1, question: { index: 1, slug: "q1", topic: "jvm", order: [0, 1, 2, 3], myPick: null } }) }, receivedAt: 0 });
    expect(state.pending).toBeNull();
    expect(myPick(state)).toBeNull();
  });

  it("Given the socket closes mid-game, then it reconnects; when the room is gone or over, then it stays closed", () => {
    const live = duelReducer(withRoom(room()), { type: "closed", gone: false });
    expect(live.connection).toBe("reconnecting");
    expect(duelReducer(withRoom(room()), { type: "closed", gone: true }).connection).toBe("closed");
    expect(duelReducer(withRoom(room({ phase: "FINISHED" })), { type: "closed", gone: false }).connection).toBe("closed");
  });
});

describe("duel helpers", () => {
  it("outcome follows the winner seat", () => {
    expect(outcome({ phase: "FINISHED", winner: 0, you: 0 })).toBe("win");
    expect(outcome({ phase: "FINISHED", winner: 1, you: 0 })).toBe("loss");
    expect(outcome({ phase: "FINISHED", winner: null, you: 1 })).toBe("draw");
    expect(outcome({ phase: "QUESTION", winner: null, you: 1 })).toBe("none");
  });

  it("names fall back to the alias, never anything else", () => {
    expect(playerName({ name: "An", alias: "AAAAAA" }, "x")).toBe("An");
    expect(playerName({ name: null, alias: "BBBBBB" }, "x")).toBe("#BBBBBB");
    expect(playerName(undefined, "Opponent")).toBe("Opponent");
  });

  it("room links follow the locale slug and share links carry ref=duel", () => {
    expect(duelRoomPath("vi", "abc234")).toBe("/dau/abc234/");
    expect(duelRoomPath("en", "abc234")).toBe("/en/duel/abc234/");
    expect(duelShareUrl("vi", "abc234")).toMatch(/\/dau\/abc234\/\?ref=duel$/);
    expect(isDuelCode("abc234")).toBe(true);
    expect(isDuelCode("ABC234")).toBe(false);
    expect(isDuelCode("abc10l")).toBe(false);
  });

  it("socket url uses wss on https and backs off to 3 s", () => {
    expect(socketUrl({ protocol: "https:", host: "steelreed.com" }, "abc234")).toBe("wss://steelreed.com/api/ws/duel?code=abc234");
    expect(socketUrl({ protocol: "http:", host: "localhost:3000" }, "abc234")).toBe("ws://localhost:3000/api/ws/duel?code=abc234");
    expect([0, 1, 2, 3, 8].map(reconnectDelay)).toEqual([500, 1000, 2000, 3000, 3000]);
  });
});
