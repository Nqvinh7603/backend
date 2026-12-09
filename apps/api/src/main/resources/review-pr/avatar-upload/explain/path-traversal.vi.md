# Ghép tên file của client vào đường dẫn lưu

`getOriginalFilename()` là chuỗi client tự gửi trong header `Content-Disposition`, Spring không làm sạch. Gửi `filename="../7/avatar.png"`: `userDir.resolve(...)` trỏ sang `/var/app/avatars/7/avatar.png`, ghi đè ảnh của user 7. `filename="../../../../etc/cron.d/x"` đi ra ngoài thư mục avatar tới bất cứ chỗ nào process có quyền ghi. Tên tuyệt đối như `/opt/app/static/index.html` còn tệ hơn: `Path.resolve` với đường dẫn tuyệt đối bỏ qua luôn `userDir`. Cùng tên file đó được ghép vào `avatar_url` mà không encode.

Sửa: không bao giờ dùng tên file của client để lưu. Tự đặt tên (UUID hoặc `avatar`) với đuôi suy ra từ loại ảnh đã kiểm tra, rồi kiểm `target.normalize().startsWith(userDir)` cho chắc.
