**Request changes**: bản refactor đổi so sánh giá trị thành so sánh tham chiếu, nên kiểm tra tác giả hỏng với id thật và moderator mất quyền xoá.

**Chặn merge**
- `CommentService.java:51`: `Long != Long` so tham chiếu; tác giả có id từ 128 trở lên nhận 403 trên chính comment của mình.

**Nên sửa**
- `CommentService.java:40`: `user.role() != MODERATOR` luôn true với role đọc từ DB; moderator không xoá được comment vi phạm.
- `CommentService.java:47`: `findById(...).get()` biến comment không tồn tại thành 500 thay vì 404 như trước.

**Điểm tốt**
- Lấy `CurrentUser` một lần và gom `requireAuthor` bỏ được đoạn lặp thật; giới hạn 15 phút dùng `Clock` inject vào nên test được.

**Test nên thêm**
- Tác giả id 1000 sửa comment của mình ra 200; moderator có role tạo bằng `new String("MODERATOR")` xoá được comment người khác.
- Sửa comment đã bị xoá ra 404.
