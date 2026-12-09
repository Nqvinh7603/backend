**Request changes**: endpoint upload ghi file theo tên và loại do client quyết định, nên ghi được ra ngoài thư mục avatar và phát HTML từ domain chính.

**Chặn merge**
- `AvatarService.java:36`: `resolve(file.getOriginalFilename())` cho phép `../` hoặc đường dẫn tuyệt đối, ghi đè avatar người khác hay file bất kỳ process ghi được.
- `AvatarService.java:30`: chỉ kiểm `getContentType()` do client khai; `x.html` khai `image/png` được lưu nguyên đuôi và phục vụ thành `text/html` (stored XSS).

**Nên sửa**
- `application.yml:9` và `AvatarService.java:37`: giới hạn 50MB cộng `getBytes()` đưa cả file vào heap; vài chục upload đồng thời là OOM.

**Điểm tốt**
- User id lấy từ phiên (`/api/me/avatar`), không nhận id từ request nên không có IDOR.

**Test nên thêm**
- Upload với `filename="../7/avatar.png"` và `filename="/tmp/x.png"`: file phải nằm trong thư mục của chính user, tên do server đặt.
- Upload file HTML khai `image/png`: phải nhận 400.
