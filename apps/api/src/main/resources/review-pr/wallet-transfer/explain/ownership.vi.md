# Không kiểm ví gửi có thuộc người đang đăng nhập

`fromWalletId` lấy thẳng từ request, và `transfer` không nhận người dùng hiện tại nên không có gì để so. Ai đăng nhập cũng gửi được `fromWalletId` của ví người khác và chuyển tiền của họ về ví mình. Đây là IDOR (Broken Object Level Authorization, mục 1 của OWASP API Top 10): xác thực đúng, phân quyền theo từng đối tượng thì không có.

Sửa: service nhận id người dùng từ phiên (không bao giờ từ body), tải ví gửi và so `ownerId`; không khớp thì trả 404 như ví không tồn tại để không lộ id hợp lệ. Có thể lọc ngay trong câu truy vấn: `findByIdAndOwnerId(fromWalletId, userId)`.
