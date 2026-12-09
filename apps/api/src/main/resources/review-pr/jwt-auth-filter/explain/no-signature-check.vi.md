# Không hề kiểm chữ ký

`parse` giải mã Base64 phần payload rồi tin luôn, không đụng tới `parts[2]`. Base64 chỉ là encoding, không bảo vệ gì: ai cũng viết được `{"sub":"admin","roles":["ADMIN"]}`, encode, gắn phần thứ ba bất kỳ như `x` rồi gửi lên. Filter đặt `Authentication` có quyền ADMIN, nên `/api/admin/**` mở cho cả internet. Secret và hàm `hmac` chỉ dùng để ký, không chỗ nào kiểm lại.

Sửa: tính lại `hmac(parts[0] + "." + parts[1])` và so với `parts[2]` đã decode bằng `MessageDigest.isEqual` (thời gian không đổi), đồng thời bắt header phải đúng HS256 trước khi đọc claim nào. Tốt hơn là dùng thư viện đã được kiểm chứng: `NimbusJwtDecoder.withSecretKey(...)` cùng `oauth2ResourceServer().jwt()` của Spring Security kiểm chữ ký, thuật toán và `exp` sẵn.
