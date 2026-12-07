import type { Locale } from "@/lib/i18n";
import type { AdminArea, AdminPageKey, BadgeKey } from "./sections";

// Chữ của khung khu quản trị: năm mục ở sidebar (areas), nhãn tab và một câu mô tả dưới tiêu đề (pages), Tổng quan.
type AreaText = { label: string; title: string };
type PageText = { label: string; description: string };
type TodoText = { what: (n: number) => string; action: string };

const strings = {
  vi: {
    area: "Quản trị",
    pending: (count: number) => `${count} việc đang chờ`,
    areas: {
      overview: { label: "Tổng quan", title: "Tổng quan" },
      people: { label: "Người dùng", title: "Người dùng" },
      orders: { label: "Đơn hàng", title: "Đơn hàng" },
      content: { label: "Nội dung", title: "Nội dung" },
      settings: { label: "Cài đặt", title: "Cài đặt" },
    } satisfies Record<AdminArea, AreaText>,
    pages: {
      overview: { label: "Tổng quan", description: "Việc cần làm, số liệu chính, phễu và hoạt động hôm nay." },
      activity: { label: "Hoạt động", description: "Thành viên đã làm gì trong một ngày (giờ Việt Nam): học câu hỏi, đọc bài, chạy code, phỏng vấn thử, mở thanh toán." },
      sources: { label: "Nguồn & phễu", description: "Người dùng mới đến từ đâu, phễu chuyển đổi 30 ngày, thử thách và mời bạn bè." },
      referrals: { label: "Giới thiệu", description: "Lời mời bạn bè bị chặn hay chờ lâu: xem bằng chứng, duyệt thưởng hoặc chặn." },
      people: { label: "Người dùng", description: "Mọi tài khoản, mới nhất ở trên. Bấm một dòng để xem chi tiết." },
      orders: { label: "Đơn hàng", description: "Mọi đơn thanh toán và yêu cầu Pro. Việc cần xử lý luôn ở đầu." },
      moderation: { label: "Bình luận & đóng góp", description: "Mọi bình luận và đóng góp. Bị báo cáo hay chờ duyệt luôn ở đầu." },
      contentStatus: { label: "Trạng thái nội dung", description: "Trạng thái đăng, nổi bật, giờ đăng và quyền truy cập của bài viết và câu hỏi." },
      plans: { label: "Gói & mã giảm giá", description: "Giá và thời hạn từng gói, ưu đãi ra mắt, mã giảm giá cho trang thanh toán." },
      banner: { label: "Banner", description: "Dải thông báo trên đầu mọi trang. Mỗi lúc chỉ một banner đang bật." },
      newsletter: { label: "Bản tin", description: "Gửi bài mới tới người đăng ký nhận email." },
      access: { label: "Phân quyền & lời mời", description: "Vai trò và quyền của từng vai trò; mời người mới vào với một vai trò." },
      alerts: { label: "Cảnh báo hệ thống", description: "Dấu hiệu dùng chung tài khoản Pro. Cảnh báo chưa xem luôn ở đầu." },
      audit: { label: "Nhật ký", description: "Ai đã làm gì trong khu quản trị, lúc nào." },
      system: { label: "Hệ thống", description: "Cài đặt chung của site." },
    } satisfies Record<AdminPageKey, PageText>,
    tabsLabel: (area: string) => `Các mục của ${area}`,
    noAccess: "Tài khoản của bạn không có quyền vào mục này.",
    backToOverview: "Về Tổng quan",
    back: (title: string) => `‹ ${title}`,
    overview: {
      todo: "Việc cần làm",
      allClear: "Không có việc nào đang chờ.",
      allClearHint: "Đơn báo đã chuyển, yêu cầu Pro, bình luận bị báo cáo, đóng góp mới và cảnh báo sẽ hiện ở đây.",
      todos: {
        paymentsClaimed: { what: (n: number) => `${n} đơn báo đã chuyển`, action: "Xác nhận" },
        proRequestsPending: { what: (n: number) => `${n} yêu cầu Pro chờ duyệt`, action: "Duyệt" },
        commentsReported: { what: (n: number) => `${n} bình luận bị báo cáo`, action: "Xem" },
        contributionsPending: { what: (n: number) => `${n} đóng góp chờ duyệt`, action: "Duyệt" },
        alertsOpen: { what: (n: number) => `${n} cảnh báo chưa xem`, action: "Xem" },
      } satisfies Record<BadgeKey, TodoText>,
      todoContext: {
        order: (code: string, amount: string) => `${code} · ${amount}`,
        request: (email: string) => email,
        comment: (target: string) => `trong ${target}`,
        contribution: (title: string) => title,
        alert: "Có thể là dùng chung tài khoản",
      },
      kpis: {
        users: "Người dùng",
        usersHint: (n: number) => `+${n} hôm nay`,
        active: "Hoạt động hôm nay",
        activeHint: (n: number) => `${n} câu đã học`,
        pro: "Đang Pro",
        revenue: "Doanh thu tháng",
        revenueHint: (n: number) => `${n} đơn trả hôm nay`,
      },
      funnel: "Phễu 7 ngày",
      funnelMore: "Chi tiết",
      today: "Hoạt động hôm nay",
      todayEmpty: "Chưa ai hoạt động hôm nay.",
      questions: (n: number) => `${n} câu`,
      seeAll: "Xem tất cả",
    },
  },
  en: {
    area: "Admin",
    pending: (count: number) => `${count} waiting`,
    areas: {
      overview: { label: "Overview", title: "Overview" },
      people: { label: "People", title: "People" },
      orders: { label: "Orders", title: "Orders" },
      content: { label: "Content", title: "Content" },
      settings: { label: "Settings", title: "Settings" },
    } satisfies Record<AdminArea, AreaText>,
    pages: {
      overview: { label: "Overview", description: "To do, key numbers, the funnel and today's activity." },
      activity: { label: "Activity", description: "What members did on one day (Vietnam time): questions learned, posts read, code runs, mock interviews, checkouts." },
      sources: { label: "Sources & funnel", description: "Where new members come from, the 30-day funnel, challenges and referrals." },
      referrals: { label: "Referrals", description: "Blocked or long-pending invites: check the evidence, pay the reward or block." },
      people: { label: "People", description: "Every account, newest first. Click a row for details." },
      orders: { label: "Orders", description: "Every payment order and Pro request. Anything waiting on you stays on top." },
      moderation: { label: "Comments & contributions", description: "Every comment and contribution. Reported or waiting ones stay on top." },
      contentStatus: { label: "Content status", description: "Publishing status, featured flag, publish time and access of posts and questions." },
      plans: { label: "Plans & discounts", description: "Price and length of each plan, the launch promo and checkout discount codes." },
      banner: { label: "Banner", description: "The notice strip at the top of every page. Only one banner is on at a time." },
      newsletter: { label: "Newsletter", description: "Email new posts to subscribers." },
      access: { label: "Roles & invites", description: "Roles and their permissions; invite someone in with a role." },
      alerts: { label: "System alerts", description: "Signs of a shared Pro account. Unseen alerts stay on top." },
      audit: { label: "Audit log", description: "Who did what in the admin area, and when." },
      system: { label: "System", description: "Site-wide settings." },
    } satisfies Record<AdminPageKey, PageText>,
    tabsLabel: (area: string) => `${area} sections`,
    noAccess: "Your account can't open this section.",
    backToOverview: "Back to overview",
    back: (title: string) => `‹ ${title}`,
    overview: {
      todo: "To do",
      allClear: "Nothing is waiting.",
      allClearHint: "Paid orders, Pro requests, reported comments, new contributions and alerts show up here.",
      todos: {
        paymentsClaimed: { what: (n: number) => `${n} ${n === 1 ? "order" : "orders"} marked paid`, action: "Confirm" },
        proRequestsPending: { what: (n: number) => `${n} Pro ${n === 1 ? "request" : "requests"} to review`, action: "Review" },
        commentsReported: { what: (n: number) => `${n} reported ${n === 1 ? "comment" : "comments"}`, action: "Open" },
        contributionsPending: { what: (n: number) => `${n} ${n === 1 ? "contribution" : "contributions"} to review`, action: "Review" },
        alertsOpen: { what: (n: number) => `${n} unseen ${n === 1 ? "alert" : "alerts"}`, action: "Open" },
      } satisfies Record<BadgeKey, TodoText>,
      todoContext: {
        order: (code: string, amount: string) => `${code} · ${amount}`,
        request: (email: string) => email,
        comment: (target: string) => `on ${target}`,
        contribution: (title: string) => title,
        alert: "Possibly a shared account",
      },
      kpis: {
        users: "People",
        usersHint: (n: number) => `+${n} today`,
        active: "Active today",
        activeHint: (n: number) => `${n} questions learned`,
        pro: "On Pro",
        revenue: "Revenue this month",
        revenueHint: (n: number) => `${n} paid today`,
      },
      funnel: "7-day funnel",
      funnelMore: "Details",
      today: "Active today",
      todayEmpty: "Nobody has been active today yet.",
      questions: (n: number) => `${n} ${n === 1 ? "question" : "questions"}`,
      seeAll: "See all",
    },
  },
};

export type AreaStrings = (typeof strings)["vi"];

export function areaStrings(locale: Locale): AreaStrings {
  return strings[locale];
}
