import { describe, expect, it } from "vitest";
import { boardReducer, fromDetail, insertAmongOpen, openCards, openIndexOf, openLists, summaryOf, type BoardState } from "./state";
import type { BoardDetail, CardDetail, CardSummary } from "./types";

const card = (id: number, listId: number, extra: Partial<CardSummary> = {}): CardSummary => ({
  id,
  listId,
  title: `c${id}`,
  cover: null,
  startDate: null,
  dueDate: null,
  done: false,
  archived: false,
  hasDescription: false,
  checkDone: 0,
  checkTotal: 0,
  comments: 0,
  labelIds: [],
  createdAt: "2026-12-01T00:00:00Z",
  ...extra,
});

const detail: BoardDetail = {
  board: { id: 1, title: "B", color: "blue", starred: false, archived: false, lastOpenedAt: null, createdAt: "2026-12-01T00:00:00Z", cardCount: 0, doneCount: 0, nextDue: null, overdueCount: 0 },
  lists: [
    { id: 10, title: "Todo", archived: false },
    { id: 11, title: "Old", archived: true },
    { id: 12, title: "Done", archived: false },
  ],
  cards: [card(1, 10), card(2, 10, { archived: true }), card(3, 10), card(4, 12)],
  labels: [{ id: 7, name: "Java", color: "orange" }],
};

const titles = (state: BoardState, listId: number) => openCards(state, listId).map((c) => c.id);

describe("insertAmongOpen (index counts open items only, like the API)", () => {
  const open = (id: number) => id !== 2;
  it("Given an archived item in between, When inserting at open index 1, Then it lands before the 2nd open item", () => {
    expect(insertAmongOpen([1, 2, 3], 9, 1, open)).toEqual([1, 2, 9, 3]);
  });
  it("Given index 0 or past the end, Then first or last", () => {
    expect(insertAmongOpen([1, 2, 3], 9, 0, open)).toEqual([9, 1, 2, 3]);
    expect(insertAmongOpen([1, 2, 3], 9, 99, open)).toEqual([1, 2, 3, 9]);
  });
  it("Given the item is already in the array, Then it is moved, not duplicated", () => {
    expect(insertAmongOpen([1, 2, 3], 3, 0, open)).toEqual([3, 1, 2]);
  });
});

describe("boardReducer", () => {
  const state = fromDetail(detail);

  it("Given a board, Then cards are grouped per list in server order and archived ones hidden", () => {
    expect(state.order[10]).toEqual([1, 2, 3]);
    expect(titles(state, 10)).toEqual([1, 3]);
    expect(openLists(state).map((list) => list.id)).toEqual([10, 12]);
  });

  it("When a card moves within its list, Then the order changes and the archived card keeps its slot", () => {
    const next = boardReducer(state, { type: "card/move", cardId: 3, toListId: 10, index: 0 });
    expect(titles(next, 10)).toEqual([3, 1]);
    expect(next.order[10]).toContain(2);
  });

  it("When a card moves to another list, Then it leaves the source and takes the slot in the target", () => {
    const next = boardReducer(state, { type: "card/move", cardId: 1, toListId: 12, index: 0 });
    expect(titles(next, 10)).toEqual([3]);
    expect(titles(next, 12)).toEqual([1, 4]);
    expect(next.cards[1].listId).toBe(12);
    expect(openIndexOf(next, 1)).toBe(0);
  });

  it("Rollback: restoring the snapshot undoes an optimistic move", () => {
    const moved = boardReducer(state, { type: "card/move", cardId: 1, toListId: 12, index: 1 });
    expect(boardReducer(moved, { type: "restore", state })).toBe(state);
  });

  it("When a new card is added at the top or bottom, Then it lands there", () => {
    const top = boardReducer(state, { type: "card/upsert", card: card(9, 10), index: 0 });
    expect(titles(top, 10)).toEqual([9, 1, 3]);
    const bottom = boardReducer(state, { type: "card/upsert", card: card(9, 10) });
    expect(titles(bottom, 10)).toEqual([1, 3, 9]);
  });

  it("When an existing card is updated in place, Then its position is kept", () => {
    const next = boardReducer(state, { type: "card/upsert", card: { ...state.cards[1], title: "new" } });
    expect(next.order[10]).toEqual([1, 2, 3]);
    expect(next.cards[1].title).toBe("new");
  });

  it("When a list is moved, Then archived lists do not count in the index", () => {
    const next = boardReducer(state, { type: "list/move", listId: 12, index: 0 });
    expect(openLists(next).map((list) => list.id)).toEqual([12, 10]);
  });

  it("When a label is deleted, Then cards lose it", () => {
    const labelled = boardReducer(state, { type: "card/upsert", card: { ...state.cards[1], labelIds: [7] } });
    const next = boardReducer(labelled, { type: "label/remove", labelId: 7 });
    expect(next.labels).toEqual([]);
    expect(next.cards[1].labelIds).toEqual([]);
  });

  it("When a list is removed, Then its cards go too", () => {
    const next = boardReducer(state, { type: "list/remove", listId: 10 });
    expect(next.cards[1]).toBeUndefined();
    expect(next.order[10]).toBeUndefined();
  });
});

describe("summaryOf", () => {
  it("Derives the card front badges from the full card", () => {
    const full: CardDetail = {
      id: 5, boardId: 1, listId: 10, listTitle: "Todo", title: "t", description: "x", cover: "red", startDate: null, dueDate: "2026-12-31", done: false, archived: false, labelIds: [7],
      checklists: [{ id: 1, title: "c", hideDone: false, items: [{ id: 1, text: "a", done: true }, { id: 2, text: "b", done: false }] }, { id: 2, title: "d", hideDone: false, items: [{ id: 3, text: "c", done: true }] }],
      comments: [{ id: 1, body: "n", createdAt: "x", updatedAt: "x" }], activity: [], createdAt: "x", updatedAt: "x",
    };
    expect(summaryOf(full)).toMatchObject({ hasDescription: true, checkDone: 2, checkTotal: 3, comments: 1, cover: "red", labelIds: [7] });
  });
});
