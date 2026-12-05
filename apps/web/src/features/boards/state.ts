import type { BoardDetail, BoardSummary, CardDetail, CardSummary, Label, ListView } from "./types";

// Trạng thái một bảng ở trình duyệt. Thứ tự nằm ở mảng (giống thứ tự rank trên server), không ở số position:
// giao diện gửi "vị trí thứ i trong các thẻ đang mở của danh sách" và server tự tính rank, nên hai bên khớp nhau.
export type BoardState = {
  board: BoardSummary;
  lists: ListView[];
  cards: Record<number, CardSummary>;
  // listId → id thẻ theo thứ tự, kể cả thẻ đã lưu trữ (ẩn khi vẽ, giữ chỗ để khôi phục về đúng chỗ).
  order: Record<number, number[]>;
  labels: Label[];
};

export type BoardAction =
  | { type: "load"; detail: BoardDetail }
  | { type: "restore"; state: BoardState }
  | { type: "board"; board: BoardSummary }
  | { type: "list/upsert"; list: ListView; index?: number }
  | { type: "list/remove"; listId: number }
  | { type: "list/move"; listId: number; index: number }
  | { type: "card/upsert"; card: CardSummary; index?: number }
  | { type: "card/move"; cardId: number; toListId: number; index: number }
  | { type: "card/remove"; cardId: number }
  | { type: "label/upsert"; label: Label }
  | { type: "label/remove"; labelId: number };

export function fromDetail(detail: BoardDetail): BoardState {
  const order: Record<number, number[]> = {};
  for (const list of detail.lists) order[list.id] = [];
  const cards: Record<number, CardSummary> = {};
  for (const card of detail.cards) {
    cards[card.id] = card;
    (order[card.listId] ??= []).push(card.id);
  }
  return { board: detail.board, lists: detail.lists, cards, order, labels: detail.labels };
}

// Chèn `id` vào `ids` sao cho nó đứng thứ `index` giữa các phần tử "mở" (isOpen), như server đếm.
export function insertAmongOpen(ids: number[], id: number, index: number, isOpen: (id: number) => boolean): number[] {
  const rest = ids.filter((other) => other !== id);
  const open = rest.filter(isOpen);
  if (index >= open.length) return [...rest, id];
  const before = open[Math.max(0, index)];
  const at = rest.indexOf(before);
  return [...rest.slice(0, at), id, ...rest.slice(at)];
}

export function openCards(state: BoardState, listId: number): CardSummary[] {
  return (state.order[listId] ?? []).map((id) => state.cards[id]).filter((card) => card && !card.archived);
}

export function openLists(state: BoardState): ListView[] {
  return state.lists.filter((list) => !list.archived);
}

export function boardReducer(state: BoardState, action: BoardAction): BoardState {
  switch (action.type) {
    case "load":
      return fromDetail(action.detail);
    case "restore":
      return action.state;
    case "board":
      return { ...state, board: action.board };
    case "list/upsert": {
      const exists = state.lists.some((list) => list.id === action.list.id);
      if (exists) return { ...state, lists: state.lists.map((list) => (list.id === action.list.id ? action.list : list)) };
      const ids = insertAmongOpen(state.lists.map((list) => list.id).concat(action.list.id), action.list.id, action.index ?? Number.MAX_SAFE_INTEGER, (id) => id === action.list.id || !state.lists.find((list) => list.id === id)?.archived);
      const byId = new Map([...state.lists, action.list].map((list) => [list.id, list]));
      return { ...state, lists: ids.map((id) => byId.get(id)!), order: { ...state.order, [action.list.id]: state.order[action.list.id] ?? [] } };
    }
    case "list/remove": {
      const order = { ...state.order };
      const cards = { ...state.cards };
      for (const id of order[action.listId] ?? []) delete cards[id];
      delete order[action.listId];
      return { ...state, lists: state.lists.filter((list) => list.id !== action.listId), order, cards };
    }
    case "list/move": {
      const archived = new Set(state.lists.filter((list) => list.archived).map((list) => list.id));
      const ids = insertAmongOpen(state.lists.map((list) => list.id), action.listId, action.index, (id) => !archived.has(id));
      const byId = new Map(state.lists.map((list) => [list.id, list]));
      return { ...state, lists: ids.map((id) => byId.get(id)!) };
    }
    case "card/upsert": {
      const previous = state.cards[action.card.id];
      const cards = { ...state.cards, [action.card.id]: action.card };
      if (previous && previous.listId === action.card.listId && action.index === undefined) return { ...state, cards };
      const order = { ...state.order };
      if (previous) order[previous.listId] = (order[previous.listId] ?? []).filter((id) => id !== action.card.id);
      const target = order[action.card.listId] ?? [];
      order[action.card.listId] = insertAmongOpen(target, action.card.id, action.index ?? Number.MAX_SAFE_INTEGER, (id) => !cards[id]?.archived);
      return { ...state, cards, order };
    }
    case "card/move": {
      const card = state.cards[action.cardId];
      if (!card) return state;
      const moved = { ...card, listId: action.toListId };
      const cards = { ...state.cards, [card.id]: moved };
      const order = { ...state.order, [card.listId]: (state.order[card.listId] ?? []).filter((id) => id !== card.id) };
      order[action.toListId] = insertAmongOpen(order[action.toListId] ?? [], card.id, action.index, (id) => !cards[id]?.archived);
      return { ...state, cards, order };
    }
    case "card/remove": {
      const card = state.cards[action.cardId];
      if (!card) return state;
      const cards = { ...state.cards };
      delete cards[action.cardId];
      return { ...state, cards, order: { ...state.order, [card.listId]: (state.order[card.listId] ?? []).filter((id) => id !== action.cardId) } };
    }
    case "label/upsert": {
      const exists = state.labels.some((label) => label.id === action.label.id);
      return { ...state, labels: exists ? state.labels.map((label) => (label.id === action.label.id ? action.label : label)) : [...state.labels, action.label] };
    }
    case "label/remove": {
      const cards: Record<number, CardSummary> = {};
      for (const [id, card] of Object.entries(state.cards)) cards[Number(id)] = card.labelIds.includes(action.labelId) ? { ...card, labelIds: card.labelIds.filter((labelId) => labelId !== action.labelId) } : card;
      return { ...state, labels: state.labels.filter((label) => label.id !== action.labelId), cards };
    }
  }
}

// Mặt trước của thẻ suy ra từ bản đầy đủ mà mọi lệnh ghi thẻ trả về.
export function summaryOf(detail: CardDetail): CardSummary {
  const items = detail.checklists.flatMap((checklist) => checklist.items);
  return {
    id: detail.id,
    listId: detail.listId,
    title: detail.title,
    cover: detail.cover,
    startDate: detail.startDate,
    dueDate: detail.dueDate,
    done: detail.done,
    archived: detail.archived,
    hasDescription: detail.description.length > 0,
    checkDone: items.filter((item) => item.done).length,
    checkTotal: items.length,
    comments: detail.comments.length,
    labelIds: detail.labelIds,
    createdAt: detail.createdAt,
  };
}

// Vị trí hiện tại của thẻ giữa các thẻ đang mở của danh sách (để hoàn tác một lần chuyển).
export function openIndexOf(state: BoardState, cardId: number): number {
  const card = state.cards[cardId];
  if (!card) return 0;
  return openCards(state, card.listId).findIndex((other) => other.id === cardId);
}
