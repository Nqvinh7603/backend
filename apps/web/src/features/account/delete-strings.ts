import type { Locale } from "@/lib/i18n";
import type { DeleteErrorCode } from "./delete-account";

// Chữ của khối "Xoá tài khoản" cuối trang Tiến độ (/me). Khớp với mục Quyền của bạn ở trang Quyền riêng tư.
const TEXT = {
  vi: {
    title: "Xoá tài khoản",
    lead: "Xoá vĩnh viễn tài khoản này. Không hoàn tác được.",
    deleted: "Bị xoá ngay:",
    deletedItems: ["Tiến độ đã đồng bộ, câu đã lưu, bảng cá nhân, hồ sơ dự án", "Bình luận (cùng các trả lời dưới bình luận đó) và đóng góp", "Lượt chạy code, lượt dùng thử, link mời, khoá IDE", "Lịch sử phỏng vấn với AI chấm, câu đã hỏi Otto, kết quả kiểm tra trình độ, bài Review PR, sự cố và AWS lab đã làm", "Sổ tay đã mua", "Mọi phiên đăng nhập trên mọi thiết bị"],
    pro: (until: string) => `Thời hạn Pro, Pro Max còn lại (tới ${until}) và sổ tay đã mua (nếu có) bị huỷ, không hoàn tiền.`,
    proNone: "Thời hạn Pro, Pro Max còn lại (kể cả trọn đời) và sổ tay đã mua, nếu có, bị huỷ, không hoàn tiền.",
    kept: "Đơn thanh toán được giữ cho kế toán nhưng không còn gắn với bạn. Bạn nhận một email xác nhận đã xoá.",
    open: "Tôi muốn xoá tài khoản",
    cancel: "Huỷ",
    typeLabel: (word: string) => `Gõ ${word} để xác nhận`,
    passwordLabel: "Mật khẩu của bạn",
    googleHint: "Tài khoản đăng nhập bằng Google: đăng nhập lại bằng Google, rồi xoá trong vòng 10 phút.",
    googleFresh: "Đã đăng nhập lại. Bạn có 10 phút để xoá.",
    googleButton: "Đăng nhập lại bằng Google",
    githubHint: "Tài khoản đăng nhập bằng GitHub: đăng nhập lại bằng GitHub, rồi xoá trong vòng 10 phút.",
    githubButton: "Đăng nhập lại bằng GitHub",
    submit: "Xoá vĩnh viễn",
    working: "Đang xoá…",
    staff: "Tài khoản chủ site hoặc quản trị viên không tự xoá được. Hãy hạ vai trò xuống thành viên trước.",
    done: "Đã xoá tài khoản. Đang về trang chủ…",
    errors: {
      confirmation_mismatch: "Chữ xác nhận chưa đúng.",
      wrong_password: "Mật khẩu chưa đúng.",
      reauth_required: "Lần đăng nhập đã quá 10 phút. Đăng nhập lại rồi xoá.",
      staff_account: "Tài khoản chủ site hoặc quản trị viên không tự xoá được.",
      rate_limited: "Nhập sai quá nhiều lần. Thử lại sau 15 phút.",
      other: "Chưa xoá được. Thử lại sau.",
    } satisfies Record<DeleteErrorCode | "other", string>,
  },
  en: {
    title: "Delete account",
    lead: "Permanently delete this account. This cannot be undone.",
    deleted: "Deleted right away:",
    deletedItems: ["Synced progress, saved items, personal boards, project dossiers", "Comments (with the replies under them) and contributions", "Code runs, trial uses, your invite link, IDE tokens", "AI-graded interview history, questions you asked Otto, level test results, Review PR, incident and AWS lab work", "Notebooks you bought", "Every sign-in session on every device"],
    pro: (until: string) => `Your remaining Pro and Pro Max time (until ${until}) and any notebooks you bought are forfeited, with no refund.`,
    proNone: "Any remaining Pro or Pro Max time (lifetime included) and any notebooks you bought are forfeited, with no refund.",
    kept: "Payment orders are kept for accounting but no longer linked to you. You get one email confirming the deletion.",
    open: "I want to delete my account",
    cancel: "Cancel",
    typeLabel: (word: string) => `Type ${word} to confirm`,
    passwordLabel: "Your password",
    googleHint: "This account signs in with Google: sign in with Google again, then delete within 10 minutes.",
    googleFresh: "Signed in again. You have 10 minutes to delete.",
    googleButton: "Sign in again with Google",
    githubHint: "This account signs in with GitHub: sign in with GitHub again, then delete within 10 minutes.",
    githubButton: "Sign in again with GitHub",
    submit: "Delete permanently",
    working: "Deleting…",
    staff: "Owner and admin accounts cannot delete themselves. Have the role lowered to member first.",
    done: "Account deleted. Taking you home…",
    errors: {
      confirmation_mismatch: "The confirmation word is not right.",
      wrong_password: "Wrong password.",
      reauth_required: "Your sign-in is older than 10 minutes. Sign in again, then delete.",
      staff_account: "Owner and admin accounts cannot delete themselves.",
      rate_limited: "Too many wrong attempts. Try again in 15 minutes.",
      other: "Could not delete the account. Try again later.",
    } satisfies Record<DeleteErrorCode | "other", string>,
  },
};

export function deleteStrings(locale: Locale) {
  return TEXT[locale];
}
