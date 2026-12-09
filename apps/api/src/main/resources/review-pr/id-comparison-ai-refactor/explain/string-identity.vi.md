# So sánh role bằng `!=` thay vì `equals`

`MODERATOR` là literal nằm trong string pool, còn `user.role()` lấy từ `AppUserDetails`, đọc từ cột `role` lúc đăng nhập: một object `String` mới. `!=` so tham chiếu nên luôn ra true, kể cả khi role đúng là "MODERATOR". Moderator rơi vào `requireAuthor` và nhận 403 khi xoá comment của người khác: comment spam, comment vi phạm không ai gỡ được. Unit test tạo `new CurrentUser(1L, "MODERATOR")` bằng literal vẫn pass, vì hai bên là cùng một object trong pool.

Sửa: `MODERATOR.equals(user.role())` (an toàn với null), hoặc tốt hơn là dùng enum `Role`, với enum thì so bằng `==` là đúng.
