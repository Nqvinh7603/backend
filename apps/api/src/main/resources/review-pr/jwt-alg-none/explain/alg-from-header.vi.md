# Token tự chọn thuật toán của nó, kể cả "none"

`verify` lấy thuật toán từ chính header của token, còn `sign` map `"none"` thành chữ ký rỗng. Kẻ tấn công base64url-encode `{"alg":"none"}` và `{"sub":"1","roles":["ADMIN"],"exp":9999999999}`, nối bằng dấu chấm và để trống phần thứ ba: `expected` là `""`, phần chữ ký cũng là `""`, khớp nhau, và request chạy với quyền admin. Không cần secret, gọi từ client nào cũng được. Đây là kiểu tấn công `alg: none` kinh điển.

Sửa: server quyết định thuật toán, không bao giờ để token quyết. Chỉ verify bằng HS256 (thuật toán duy nhất `issue` dùng) và từ chối mọi header có `alg` không phải đúng `HS256`. Tốt hơn nữa, bỏ code tự viết và dùng resource server của Spring Security với `NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256)`, vốn kiểm luôn `exp` và `nbf`.
