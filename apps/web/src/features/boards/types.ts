// Kiểu dữ liệu của /api/me/boards (module board của API). Ngày dạng "2026-12-31", thời điểm dạng ISO.
// cardCount/doneCount/overdueCount/nextDue: thẻ đang hiện trên bảng (thẻ và danh sách chưa lưu trữ); "xong" là cờ done của thẻ.
export type BoardSummary = {
  id: number;
  title: string;
  color: string;
  starred: boolean;
  archived: boolean;
  lastOpenedAt: string | null;
  createdAt: string;
  cardCount: number;
  doneCount: number;
  nextDue: string | null;
  overdueCount: number;
};
// Thẻ ở dải "Sắp đến hạn": chưa xong, hạn trong N ngày tới hoặc đã quá hạn, trên bảng đang mở.
export type DueCard = { cardId: number; boardId: number; boardTitle: string; boardColor: string; title: string; dueDate: string };
export type ListView = { id: number; title: string; archived: boolean };
export type Label = { id: number; name: string; color: string };
export type CardSummary = {
  id: number;
  listId: number;
  title: string;
  cover: string | null;
  startDate: string | null;
  dueDate: string | null;
  done: boolean;
  archived: boolean;
  hasDescription: boolean;
  checkDone: number;
  checkTotal: number;
  comments: number;
  labelIds: number[];
  createdAt: string;
};
export type BoardDetail = { board: BoardSummary; lists: ListView[]; cards: CardSummary[]; labels: Label[] };
export type ChecklistItem = { id: number; text: string; done: boolean };
export type Checklist = { id: number; title: string; hideDone: boolean; items: ChecklistItem[] };
export type CardComment = { id: number; body: string; createdAt: string; updatedAt: string };
export type ActivityKind = "created" | "moved" | "moved_board" | "due" | "done" | "item_done" | "archived" | "restored" | "copied";
export type Activity = { id: number; kind: ActivityKind; payload: Record<string, string | null>; createdAt: string };
export type CardDetail = {
  id: number;
  boardId: number;
  listId: number;
  listTitle: string;
  title: string;
  description: string;
  cover: string | null;
  startDate: string | null;
  dueDate: string | null;
  done: boolean;
  archived: boolean;
  labelIds: number[];
  checklists: Checklist[];
  comments: CardComment[];
  activity: Activity[];
  createdAt: string;
  updatedAt: string;
};
export type SearchHit = { cardId: number; boardId: number; boardTitle: string; boardColor: string; listId: number; listTitle: string; title: string; archived: boolean };

// PATCH thẻ: null/thiếu = giữ nguyên; "" xoá mô tả, bìa, ngày.
export type CardPatch = Partial<{ title: string; description: string; cover: string; startDate: string; dueDate: string; done: boolean; archived: boolean; labelIds: number[] }>;

export type ImportFile = {
  title?: string;
  color?: string;
  lists: { title: string; cards?: { title: string; desc?: string; labels?: string[]; due?: string | null; checklist?: { t: string; done?: boolean }[] }[] }[];
};

export const LIMITS = { boards: 20, lists: 30, cards: 1000, title: 100, cardTitle: 200, description: 10_000, labelName: 40, item: 300, comment: 5000 } as const;
