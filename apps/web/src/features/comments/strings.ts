import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import type { ReportReason } from "./types";

const vi = {
  title: "Bình luận",
  count: (n: number) => (n === 0 ? "Bình luận" : `${n} bình luận`),
  placeholder: "Viết bình luận…",
  replyPlaceholder: "Viết trả lời…",
  hint: "Hỗ trợ **đậm**, _nghiêng_, `code`, khối ```code``` và tối đa 2 link.",
  send: "Gửi",
  sending: "Đang gửi…",
  reply: "Trả lời",
  edit: "Sửa",
  save: "Lưu",
  cancel: "Huỷ",
  delete: "Xoá",
  confirmDelete: "Xoá bình luận này?",
  report: "Báo cáo",
  reported: "Đã báo cáo",
  edited: "đã sửa",
  empty: "Chưa có bình luận nào. Hãy là người đầu tiên.",
  loading: "Đang tải bình luận…",
  loadFailed: "Không tải được bình luận.",
  retry: "Thử lại",
  more: "Xem thêm bình luận",
  moreReplies: (n: number) => `Xem thêm ${n} trả lời`,
  signIn: "Đăng nhập để bình luận.",
  signInButton: "Đăng nhập",
  banned: "Tài khoản của bạn không còn được bình luận trên site này.",
  deleted: "Bình luận đã bị xoá.",
  hiddenOther: "Bình luận đang chờ kiểm duyệt.",
  hiddenMine: "Đang ẩn chờ kiểm duyệt vì bị báo cáo. Chỉ bạn thấy bình luận này.",
  rules: "Quy tắc cộng đồng",
  reportTitle: "Báo cáo bình luận",
  reportLead: "Bình luận bị 3 người báo cáo sẽ tạm ẩn chờ quản trị xem.",
  reportNote: "Ghi chú (không bắt buộc)",
  reportSend: "Gửi báo cáo",
  reportThanks: "Cảm ơn bạn, quản trị sẽ xem bình luận này.",
  reasons: { SPAM: "Spam hoặc quảng cáo", ABUSE: "Xúc phạm, thù ghét", OFF_TOPIC: "Lạc đề", OTHER: "Lý do khác" } satisfies Record<ReportReason, string>,
  errors: {
    rate_limited: "Bạn bình luận hơi nhanh. Đợi một chút rồi gửi lại.",
    too_many_links: "Mỗi bình luận có tối đa 2 link.",
    spam: "Bình luận trông giống spam nên không được đăng.",
    comment_too_long: "Bình luận dài tối đa 2000 ký tự.",
    empty_comment: "Bình luận không được để trống.",
    comment_banned: "Tài khoản của bạn không còn được bình luận.",
    edit_window_closed: "Chỉ sửa được trong 15 phút sau khi đăng.",
    unauthenticated: "Phiên đăng nhập đã hết. Đăng nhập lại để tiếp tục.",
  } as Record<string, string>,
};

const en: typeof vi = {
  title: "Comments",
  count: (n: number) => (n === 0 ? "Comments" : n === 1 ? "1 comment" : `${n} comments`),
  placeholder: "Write a comment…",
  replyPlaceholder: "Write a reply…",
  hint: "Supports **bold**, _italic_, `code`, ```code blocks``` and up to 2 links.",
  send: "Post",
  sending: "Posting…",
  reply: "Reply",
  edit: "Edit",
  save: "Save",
  cancel: "Cancel",
  delete: "Delete",
  confirmDelete: "Delete this comment?",
  report: "Report",
  reported: "Reported",
  edited: "edited",
  empty: "No comments yet. Be the first.",
  loading: "Loading comments…",
  loadFailed: "Could not load comments.",
  retry: "Try again",
  more: "Show more comments",
  moreReplies: (n: number) => `Show ${n} more ${n === 1 ? "reply" : "replies"}`,
  signIn: "Sign in to comment.",
  signInButton: "Sign in",
  banned: "Your account can no longer comment on this site.",
  deleted: "This comment was deleted.",
  hiddenOther: "This comment is waiting for moderation.",
  hiddenMine: "Hidden for moderation after reports. Only you can see it.",
  rules: "Community rules",
  reportTitle: "Report comment",
  reportLead: "A comment reported by 3 people is hidden until a moderator looks at it.",
  reportNote: "Note (optional)",
  reportSend: "Send report",
  reportThanks: "Thanks, a moderator will look at this comment.",
  reasons: { SPAM: "Spam or advertising", ABUSE: "Abuse or hate", OFF_TOPIC: "Off topic", OTHER: "Something else" },
  errors: {
    rate_limited: "You are commenting a bit fast. Wait a moment and try again.",
    too_many_links: "A comment can have at most 2 links.",
    spam: "This comment looks like spam, so it was not posted.",
    comment_too_long: "A comment can be at most 2000 characters.",
    empty_comment: "A comment cannot be empty.",
    comment_banned: "Your account can no longer comment.",
    edit_window_closed: "Comments can only be edited for 15 minutes after posting.",
    unauthenticated: "Your session ended. Sign in again to continue.",
  },
};

export type CommentStrings = typeof vi;

export function commentStrings(locale: Locale): CommentStrings {
  return locale === "vi" ? vi : en;
}

// Ngày giờ tương đối ("3 phút trước", "2 days ago"); quá 30 ngày thì in ngày.
export function relativeTime(iso: string, locale: Locale, now = Date.now()) {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  const format = new Intl.RelativeTimeFormat(locale === "vi" ? "vi" : "en", { numeric: "auto" });
  const abs = Math.abs(seconds);
  if (abs < 60) return format.format(Math.trunc(seconds), "second");
  if (abs < 3600) return format.format(Math.trunc(seconds / 60), "minute");
  if (abs < 86_400) return format.format(Math.trunc(seconds / 3600), "hour");
  if (abs < 30 * 86_400) return format.format(Math.trunc(seconds / 86_400), "day");
  return new Date(iso).toLocaleDateString(intlLocale(locale), { day: "numeric", month: "short", year: "numeric" });
}
