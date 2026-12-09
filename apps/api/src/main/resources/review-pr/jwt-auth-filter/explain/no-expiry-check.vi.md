# Bỏ qua claim exp, token không bao giờ hết hạn

`issue` ghi `exp = now + 15 phút`, nhưng `parse` trả payload mà không so `exp` với thời điểm hiện tại. Token bị lộ qua log, proxy hay máy dùng chung vẫn dùng được cả tháng sau. Đổi mật khẩu hay khoá user cũng không giúp gì, vì TTL ngắn là thứ duy nhất giới hạn một token bị lộ.

Sửa: sau khi kiểm chữ ký, từ chối token khi `Instant.now().getEpochSecond() >= payload.exp()` (cho lệch đồng hồ tối đa 30 tới 60 giây), và coi token thiếu `exp` là không hợp lệ. Inject `Clock` để test tua thời gian qua mốc 15 phút được.
