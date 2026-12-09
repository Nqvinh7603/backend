# exp ghi bằng mili giây nhưng kiểm bằng giây, nên token không bao giờ hết hạn

`issue` đặt `exp` bằng `clock.millis() + 15 phút`, khoảng `1.78e12`. `verify` so nó với `getEpochSecond()`, khoảng `1.78e9`. Giá trị mili giây luôn lớn hơn cả nghìn lần, nên nhánh "Token expired" không bao giờ chạy: mọi token từng phát ra còn hiệu lực hàng chục nghìn năm. Token lộ trong log hay trên điện thoại bị mất dùng được mãi, và thu hồi role của ai đó cũng vô ích cho tới khi đổi secret, mà đổi secret thì mọi người bị đăng xuất.

Sửa: theo RFC 7519, `exp` là NumericDate tính bằng giây. Phát `clock.instant().plus(TTL).getEpochSecond()` và giữ phép so sánh bằng giây, cho phép lệch đồng hồ một chút (30 đến 60 s). Thêm test: phát token, đẩy `Clock` cố định lên 16 phút và mong bị từ chối.
