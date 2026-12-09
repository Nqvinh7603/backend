Cho người dùng tải ảnh đại diện lên trang hồ sơ. Ảnh lưu trên disk của server, phục vụ tĩnh qua `/avatars/**`.

**Thay đổi**
- `POST /api/me/avatar` (multipart, field `file`) trong `ProfileController`; user id lấy từ phiên đăng nhập.
- `AvatarService.replaceAvatar`: chặn file rỗng, chỉ nhận PNG, JPEG, WebP, lưu vào `/var/app/avatars/<userId>/` và cập nhật `avatar_url`.
- `WebConfig` phục vụ thư mục avatar tại `/avatars/**`.
- Tăng giới hạn multipart lên 50MB vì ảnh chụp từ điện thoại đời mới thường 8–15MB.

**Kiểm thử**
- Upload `me.png` 2MB: file nằm ở `/var/app/avatars/42/me.png`, `GET /avatars/42/me.png` trả đúng ảnh.
- Upload file PDF: nhận 400 "Only PNG, JPEG or WebP images are allowed".
