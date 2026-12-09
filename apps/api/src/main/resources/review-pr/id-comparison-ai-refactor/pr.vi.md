Refactor `CommentService`: phần tìm comment và kiểm tra tác giả bị lặp ở `edit` và `delete`, giờ gom vào hai helper private. Thêm luôn giới hạn sửa comment trong 15 phút.

**Thay đổi**
- Record `CurrentUser` (id + role) lấy một lần từ `Authentication`, thay cho hai tham số `Long currentUserId` / `boolean moderator`.
- Helper `findComment` và `requireAuthor` dùng chung cho `edit` và `delete`.
- Comment chỉ sửa được trong 15 phút sau khi đăng; lưu `edited_at` (cột đã thêm ở V57).
- Moderator vẫn xoá được mọi comment.

**Kiểm thử**
- `CommentServiceTest` cũ vẫn pass sau khi sửa chỗ gọi: tác giả 1 sửa comment của mình, user 2 nhận 403, moderator xoá được.
- Test mới: sửa sau 16 phút ném `CommentLockedException`.
