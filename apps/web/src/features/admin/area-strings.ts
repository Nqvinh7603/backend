import type { Locale } from "@/lib/i18n";
import type { AdminGroup, AdminPageKey } from "./sections";

// Chữ của khung khu quản trị: menu trái, bộ chọn mục trên điện thoại, đầu trang từng mục, Tổng quan.
type PageText = { label: string; title: string; description: string };

const strings = {
  vi: {
    area: "Quản trị",
    pending: (count: number) => `${count} việc đang chờ`,
    groups: { overview: "", people: "Người dùng", pro: "Pro & thanh toán", content: "Nội dung", newsletter: "", system: "Hệ thống" } satisfies Record<AdminGroup, string>,
    pages: {
      overview: { label: "Tổng quan", title: "Tổng quan", description: "Việc đang chờ xử lý, vài con số chính và thao tác quản trị gần đây." },
      users: { label: "Người dùng", title: "Người dùng", description: "Tìm tài khoản, đổi vai trò, khoá hay mở khoá." },
      roles: { label: "Vai trò", title: "Vai trò", description: "Vai trò tuỳ chỉnh và quyền của từng vai trò." },
      invites: { label: "Lời mời", title: "Lời mời", description: "Mời người mới vào với một vai trò, kèm Pro nếu cần." },
      proOrders: { label: "Đơn thanh toán", title: "Đơn thanh toán", description: "Đơn chuyển khoản VietQR. Đơn \"đã chuyển\" chờ bạn đối chiếu và xác nhận." },
      proRequests: { label: "Yêu cầu Pro", title: "Yêu cầu Pro", description: "Người đọc xin mở Pro miễn phí. Duyệt kèm hạn dùng hoặc từ chối có lý do." },
      proMembers: { label: "Thành viên Pro", title: "Thành viên Pro", description: "Ai đang có Pro, từ nguồn nào, tới bao giờ. Cấp tay hoặc thu hồi." },
      proPlans: { label: "Gói & ưu đãi", title: "Gói & ưu đãi", description: "Giá và thời hạn từng gói, ưu đãi ra mắt." },
      content: { label: "Bài viết & câu hỏi", title: "Bài viết & câu hỏi", description: "Trạng thái đăng, nổi bật, giờ đăng và quyền truy cập của bài viết và câu hỏi." },
      comments: { label: "Bình luận", title: "Bình luận", description: "Bình luận bị báo cáo hay đang ẩn, và người bị chặn bình luận." },
      contributions: { label: "Đóng góp", title: "Đóng góp", description: "Góp ý và câu hỏi người đọc gửi. Câu hỏi được nhận hiện ở cuối bài." },
      newsletter: { label: "Bản tin", title: "Bản tin", description: "Gửi bài mới tới người đăng ký nhận email." },
      alerts: { label: "Cảnh báo", title: "Cảnh báo", description: "Dấu hiệu dùng chung tài khoản Pro: chạm hạn mức, nhiều quốc gia, nhiều phiên, xem dồn dập." },
      sources: { label: "Nguồn người dùng", title: "Nguồn người dùng", description: "Người dùng mới đến từ đâu: lượt vào, đăng ký và mua Pro theo từng kênh." },
      audit: { label: "Nhật ký", title: "Nhật ký", description: "Ai đã làm gì trong khu quản trị, lúc nào." },
      settings: { label: "Cài đặt", title: "Cài đặt", description: "Cài đặt chung của site." },
    } satisfies Record<AdminPageKey, PageText>,
    noAccess: "Tài khoản của bạn không có quyền vào mục này.",
    backToOverview: "Về Tổng quan",
    overview: {
      todo: "Việc cần làm",
      allClear: "Không có việc nào đang chờ.",
      allClearHint: "Đơn thanh toán, yêu cầu Pro, bình luận bị báo cáo, cảnh báo và đóng góp mới sẽ hiện ở đây.",
      open: "Xử lý",
      actions: {
        paymentsClaimed: (n: number) => `${n} đơn chờ xác nhận`,
        proRequestsPending: (n: number) => `${n} yêu cầu Pro`,
        commentsReported: (n: number) => `${n} bình luận bị báo cáo`,
        alertsOpen: (n: number) => `${n} cảnh báo`,
        contributionsPending: (n: number) => `${n} đóng góp chờ duyệt`,
      },
      numbers: "Con số chính",
      usersTotal: "Người dùng",
      usersNew7d: (n: number) => `+${n} trong 7 ngày`,
      proActive: "Đang có Pro",
      revenue: "Doanh thu tháng này",
      revenueHint: "đơn đã xác nhận",
      recent: "Thao tác gần đây",
      recentEmpty: "Chưa có thao tác nào.",
      allAudit: "Xem nhật ký",
      system: "hệ thống",
      loadFailed: "Chưa tải được số liệu.",
    },
  },
  en: {
    area: "Admin",
    pending: (count: number) => `${count} waiting`,
    groups: { overview: "", people: "People", pro: "Pro & payments", content: "Content", newsletter: "", system: "System" } satisfies Record<AdminGroup, string>,
    pages: {
      overview: { label: "Overview", title: "Overview", description: "What's waiting for you, a few key numbers and recent admin actions." },
      users: { label: "Users", title: "Users", description: "Find accounts, change roles, disable or re-enable them." },
      roles: { label: "Roles", title: "Roles", description: "Custom roles and the permissions each role holds." },
      invites: { label: "Invites", title: "Invites", description: "Invite someone in with a role, with Pro if needed." },
      proOrders: { label: "Payment orders", title: "Payment orders", description: "VietQR transfer orders. Orders marked paid wait for you to check and confirm." },
      proRequests: { label: "Pro requests", title: "Pro requests", description: "Readers asking for free Pro. Approve with an end date or reject with a reason." },
      proMembers: { label: "Pro members", title: "Pro members", description: "Who has Pro, from which source and until when. Grant by hand or revoke." },
      proPlans: { label: "Plans & promo", title: "Plans & promo", description: "Price and length of each plan, and the launch promo." },
      content: { label: "Posts & questions", title: "Posts & questions", description: "Publishing status, featured flag, publish time and access of posts and questions." },
      comments: { label: "Comments", title: "Comments", description: "Reported or hidden comments, and people banned from commenting." },
      contributions: { label: "Contributions", title: "Contributions", description: "Suggestions and questions sent by readers. Accepted questions show at the end of the post." },
      newsletter: { label: "Newsletter", title: "Newsletter", description: "Email new posts to subscribers." },
      alerts: { label: "Alerts", title: "Alerts", description: "Signs of a shared Pro account: daily limit hit, many countries, many sessions, bursts." },
      sources: { label: "Sources", title: "Member sources", description: "Where new members come from: visits, sign-ups and Pro purchases per channel." },
      audit: { label: "Audit log", title: "Audit log", description: "Who did what in the admin area, and when." },
      settings: { label: "Settings", title: "Settings", description: "Site-wide settings." },
    } satisfies Record<AdminPageKey, PageText>,
    noAccess: "Your account can't open this section.",
    backToOverview: "Back to overview",
    overview: {
      todo: "To do",
      allClear: "Nothing is waiting.",
      allClearHint: "Payment orders, Pro requests, reported comments, alerts and new contributions show up here.",
      open: "Review",
      actions: {
        paymentsClaimed: (n: number) => `${n} ${n === 1 ? "order" : "orders"} to confirm`,
        proRequestsPending: (n: number) => `${n} Pro ${n === 1 ? "request" : "requests"}`,
        commentsReported: (n: number) => `${n} reported ${n === 1 ? "comment" : "comments"}`,
        alertsOpen: (n: number) => `${n} ${n === 1 ? "alert" : "alerts"}`,
        contributionsPending: (n: number) => `${n} ${n === 1 ? "contribution" : "contributions"} to review`,
      },
      numbers: "Key numbers",
      usersTotal: "Users",
      usersNew7d: (n: number) => `+${n} in 7 days`,
      proActive: "On Pro",
      revenue: "Revenue this month",
      revenueHint: "confirmed orders",
      recent: "Recent actions",
      recentEmpty: "No actions yet.",
      allAudit: "Open the audit log",
      system: "system",
      loadFailed: "Couldn't load the numbers.",
    },
  },
};

export type AreaStrings = (typeof strings)["vi"];

export function areaStrings(locale: Locale): AreaStrings {
  return strings[locale];
}
