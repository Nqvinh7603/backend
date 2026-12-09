# Tin Content-Type do client gửi

`file.getContentType()` là header của từng part do client tự đặt, không phải kết quả server đọc file. Kẻ tấn công upload `x.html` chứa `<script>` và khai `Content-Type: image/png`: qua kiểm tra, file được lưu nguyên đuôi `.html`. `/avatars/**` phục vụ file tĩnh và Spring suy ra loại nội dung từ đuôi file, nên `GET /avatars/42/x.html` trả `text/html` từ chính domain của mình. Gửi link đó cho admin là chạy được JavaScript trong origin của ứng dụng (stored XSS). File `.svg` có script cũng vậy.

Sửa: xác định loại ảnh từ nội dung (magic bytes, hoặc decode bằng `ImageIO`), chỉ nhận PNG/JPEG/WebP thật, đặt đuôi theo loại đã xác định. Phục vụ kèm `X-Content-Type-Options: nosniff`, tốt nhất từ một domain riêng cho nội dung người dùng.
