// Dạng dữ liệu của /api/comments (apps/api comment/web). Bản giữ chỗ (đã xoá, hoặc bị ẩn mà không phải của mình) không có
// body và author.
export type CommentStatus = "VISIBLE" | "HIDDEN" | "DELETED";
export type CommentAuthor = { id: number; name?: string; avatarUrl?: string; username?: string };
export type CommentItem = {
  id: number;
  parentId?: number;
  author?: CommentAuthor;
  body?: string;
  status: CommentStatus;
  createdAt: string;
  editedAt?: string;
  mine: boolean;
  canEdit: boolean;
  reported: boolean;
};
export type ThreadItem = { comment: CommentItem; replies: CommentItem[]; replyCount: number };
export type ThreadPage = { target: string; count: number; items: ThreadItem[]; nextCursor?: string | null; viewerBanned: boolean };
export type RepliesPage = { items: CommentItem[]; nextCursor?: string | null };
export type ReportReason = "SPAM" | "ABUSE" | "OFF_TOPIC" | "OTHER";

// Khớp CommentLimits ở API (chỉ để báo sớm trên giao diện; server vẫn là nơi quyết).
export const COMMENT_MAX_LENGTH = 2000;
export const EDIT_WINDOW_MINUTES = 15;

export type CommentTargetKind = "post" | "question";
export function commentTarget(kind: CommentTargetKind, key: string) {
  return `${kind}:${key}`;
}
