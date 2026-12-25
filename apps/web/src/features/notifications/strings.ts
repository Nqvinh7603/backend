import type { Locale } from "@/lib/i18n";
import type { Category } from "./types";

type Text = {
  title: string;
  open: (unread: string) => string;
  readAll: string;
  seeAll: string;
  empty: string;
  emptyUnread: string;
  all: string;
  unread: string;
  isUnread: string;
  loadFailed: string;
  retry: string;
  more: string;
  remove: string;
  signIn: string;
  settings: string;
  settingsHint: string;
  saveFailed: string;
  view: string;
  categories: Record<Exclude<Category, "account">, { label: string; hint: string }>;
};

const vi: Text = {
  title: "Thông báo",
  open: (unread) => (unread ? `Thông báo, ${unread} chưa đọc` : "Thông báo"),
  readAll: "Đánh dấu đã đọc hết",
  seeAll: "Xem tất cả và cài đặt",
  empty: "Chưa có thông báo nào.",
  emptyUnread: "Bạn đã đọc hết.",
  all: "Tất cả",
  unread: "Chưa đọc",
  isUnread: "Chưa đọc",
  loadFailed: "Chưa tải được thông báo.",
  retry: "Thử lại",
  more: "Xem thêm",
  remove: "Xoá thông báo",
  signIn: "Đăng nhập để xem thông báo của bạn.",
  settings: "Cài đặt",
  settingsHint: "Chọn loại thông báo bạn muốn nhận. Chỉ áp dụng cho chuông trên web, không đổi email. Thông báo về gói, đơn hàng và tài khoản luôn bật. Thông báo được giữ 90 ngày.",
  saveFailed: "Chưa lưu được, thử lại nhé.",
  view: "Xem",
  categories: {
    community: { label: "Trả lời bình luận", hint: "Có người trả lời trong bình luận của bạn" },
    study: { label: "Nhắc học", hint: "Câu gợi ý, thẻ tới hạn ôn, tổng kết tuần" },
    news: { label: "Tin mới và ưu đãi", hint: "Bài mới, tính năng mới, giá đang giảm" },
    staff: { label: "Việc quản trị", hint: "Bình luận mới, yêu cầu Pro, báo lỗi" },
  },
};

const en: Text = {
  title: "Notifications",
  open: (unread) => (unread ? `Notifications, ${unread} unread` : "Notifications"),
  readAll: "Mark all as read",
  seeAll: "See all and settings",
  empty: "No notifications yet.",
  emptyUnread: "You are all caught up.",
  all: "All",
  unread: "Unread",
  isUnread: "Unread",
  loadFailed: "Notifications could not be loaded.",
  retry: "Try again",
  more: "Show more",
  remove: "Delete notification",
  signIn: "Sign in to see your notifications.",
  settings: "Settings",
  settingsHint: "Choose what to be told about. For the bell on this site only, email stays as it is. Notifications about your plan, orders and account are always on. Kept for 90 days.",
  saveFailed: "Not saved, please try again.",
  view: "Open",
  categories: {
    community: { label: "Comment replies", hint: "Someone replied in a thread you are in" },
    study: { label: "Study reminders", hint: "Suggested questions, cards due, weekly summary" },
    news: { label: "News and offers", hint: "New posts, new features, prices on sale" },
    staff: { label: "Admin work", hint: "New comments, Pro requests, bug reports" },
  },
};

export const notificationStrings = (locale: Locale) => (locale === "vi" ? vi : en);
