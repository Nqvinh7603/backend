"use client";

import { api } from "@/features/api/client";
import type { BoardDetail, BoardSummary, CardDetail, CardPatch, DueCard, ImportFile, Label, ListView, SearchHit } from "./types";

// Mọi lệnh của bảng cá nhân; API kiểm tra chủ sở hữu ở từng lệnh (id của người khác = 404).
const B = "/me/boards";
const card = (boardId: number, cardId: number) => `${B}/${boardId}/cards/${cardId}`;

export const boardsApi = {
  list: () => api<BoardSummary[]>(B),
  create: (body: { title: string; color: string; template: "blank" | "study-6w"; locale: string }) => api<BoardSummary>(B, { method: "POST", body }),
  importFile: (file: ImportFile & { boardId?: number }) => api<BoardSummary>(`${B}/import`, { method: "POST", body: file }),
  get: (id: number) => api<BoardDetail>(`${B}/${id}`),
  update: (id: number, body: Partial<{ title: string; color: string; starred: boolean; archived: boolean }>) => api<BoardSummary>(`${B}/${id}`, { method: "PATCH", body }),
  move: (id: number, index: number) => api<void>(`${B}/${id}/move`, { method: "POST", body: { index } }),
  copy: (id: number, title: string) => api<BoardSummary>(`${B}/${id}/copy`, { method: "POST", body: { title } }),
  remove: (id: number) => api<void>(`${B}/${id}`, { method: "DELETE" }),
  due: (days = 7, limit = 4) => api<DueCard[]>(`${B}/due?days=${days}&limit=${limit}`),
  search: (q: string) => api<SearchHit[]>(`${B}/search?q=${encodeURIComponent(q)}`),

  createList: (boardId: number, title: string, index?: number) => api<ListView>(`${B}/${boardId}/lists`, { method: "POST", body: { title, index } }),
  updateList: (boardId: number, listId: number, body: Partial<{ title: string; archived: boolean }>) => api<ListView>(`${B}/${boardId}/lists/${listId}`, { method: "PATCH", body }),
  moveList: (boardId: number, listId: number, index: number) => api<void>(`${B}/${boardId}/lists/${listId}/move`, { method: "POST", body: { index } }),
  deleteList: (boardId: number, listId: number) => api<void>(`${B}/${boardId}/lists/${listId}`, { method: "DELETE" }),
  copyList: (boardId: number, listId: number, title: string) => api<BoardDetail>(`${B}/${boardId}/lists/${listId}/copy`, { method: "POST", body: { title } }),
  moveAllCards: (boardId: number, listId: number, toListId: number) => api<BoardDetail>(`${B}/${boardId}/lists/${listId}/move-cards`, { method: "POST", body: { toListId } }),
  archiveAllCards: (boardId: number, listId: number) => api<BoardDetail>(`${B}/${boardId}/lists/${listId}/archive-cards`, { method: "POST" }),
  sortList: (boardId: number, listId: number, by: "due" | "created" | "name") => api<BoardDetail>(`${B}/${boardId}/lists/${listId}/sort`, { method: "POST", body: { by } }),

  createLabel: (boardId: number, name: string, color: string) => api<Label>(`${B}/${boardId}/labels`, { method: "POST", body: { name, color } }),
  updateLabel: (boardId: number, labelId: number, body: Partial<{ name: string; color: string }>) => api<Label>(`${B}/${boardId}/labels/${labelId}`, { method: "PATCH", body }),
  deleteLabel: (boardId: number, labelId: number) => api<void>(`${B}/${boardId}/labels/${labelId}`, { method: "DELETE" }),

  createCard: (boardId: number, listId: number, title: string, index?: number) => api<CardDetail>(`${B}/${boardId}/cards`, { method: "POST", body: { listId, title, index } }),
  getCard: (boardId: number, cardId: number) => api<CardDetail>(card(boardId, cardId)),
  updateCard: (boardId: number, cardId: number, body: CardPatch) => api<CardDetail>(card(boardId, cardId), { method: "PATCH", body }),
  moveCard: (boardId: number, cardId: number, target: { boardId?: number; listId: number; index: number }) => api<CardDetail>(`${card(boardId, cardId)}/move`, { method: "POST", body: target }),
  copyCard: (boardId: number, cardId: number, body: { boardId?: number; listId: number; index: number; title: string; keepLabels: boolean; keepChecklists: boolean; keepComments: boolean }) =>
    api<CardDetail>(`${card(boardId, cardId)}/copy`, { method: "POST", body }),
  deleteCard: (boardId: number, cardId: number) => api<void>(card(boardId, cardId), { method: "DELETE" }),

  addChecklist: (boardId: number, cardId: number, title: string) => api<CardDetail>(`${card(boardId, cardId)}/checklists`, { method: "POST", body: { title } }),
  updateChecklist: (boardId: number, cardId: number, checklistId: number, body: Partial<{ title: string; hideDone: boolean }>) => api<CardDetail>(`${card(boardId, cardId)}/checklists/${checklistId}`, { method: "PATCH", body }),
  deleteChecklist: (boardId: number, cardId: number, checklistId: number) => api<CardDetail>(`${card(boardId, cardId)}/checklists/${checklistId}`, { method: "DELETE" }),
  addItem: (boardId: number, cardId: number, checklistId: number, text: string) => api<CardDetail>(`${card(boardId, cardId)}/checklists/${checklistId}/items`, { method: "POST", body: { text } }),
  updateItem: (boardId: number, cardId: number, itemId: number, body: Partial<{ text: string; done: boolean }>) => api<CardDetail>(`${card(boardId, cardId)}/items/${itemId}`, { method: "PATCH", body }),
  moveItem: (boardId: number, cardId: number, itemId: number, index: number, checklistId?: number) => api<CardDetail>(`${card(boardId, cardId)}/items/${itemId}/move`, { method: "POST", body: { index, checklistId } }),
  deleteItem: (boardId: number, cardId: number, itemId: number) => api<CardDetail>(`${card(boardId, cardId)}/items/${itemId}`, { method: "DELETE" }),

  addComment: (boardId: number, cardId: number, body: string) => api<CardDetail>(`${card(boardId, cardId)}/comments`, { method: "POST", body: { body } }),
  updateComment: (boardId: number, cardId: number, commentId: number, body: string) => api<CardDetail>(`${card(boardId, cardId)}/comments/${commentId}`, { method: "PATCH", body: { body } }),
  deleteComment: (boardId: number, cardId: number, commentId: number) => api<CardDetail>(`${card(boardId, cardId)}/comments/${commentId}`, { method: "DELETE" }),
};
