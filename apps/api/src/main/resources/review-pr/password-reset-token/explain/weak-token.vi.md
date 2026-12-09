# Mã đặt lại ngắn và đoán trước được

Mã 6 số chỉ có 1.000.000 giá trị, và `/password/reset` không giới hạn số lần thử: một script 200 request mỗi giây thử hết trong chưa tới 90 phút. `java.util.Random` còn tệ hơn: nó là bộ sinh đồng dư tuyến tính với trạng thái 48 bit, kẻ tấn công xin vài mã cho chính tài khoản của mình là suy ra được trạng thái và tính trước các mã tiếp theo, kể cả mã của nạn nhân. Mã còn lưu dạng plain text, ai đọc được bảng đó là đặt lại được mọi tài khoản.

Sửa: sinh tối thiểu 128 bit bằng `SecureRandom` (ví dụ 32 byte, Base64url) và gửi dạng link; chỉ lưu SHA-256 của mã và tìm theo hash. Nếu vẫn muốn mã ngắn cho điện thoại thì phải giới hạn số lần thử chặt theo tài khoản và theo IP.
