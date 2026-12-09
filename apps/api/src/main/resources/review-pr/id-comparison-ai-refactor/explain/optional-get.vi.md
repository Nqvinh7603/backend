# `Optional.get()` biến comment không tồn tại thành lỗi 500

Code cũ ném `CommentNotFoundException` (được map sang 404). Bản refactor gọi `findById(commentId).get()`, ném `NoSuchElementException` khi comment không còn: client nhận 500 thay vì 404. Tình huống rất thường gặp: user xoá comment ở tab này rồi bấm sửa ở tab khác, hoặc app mobile retry lệnh xoá. Mỗi lần như vậy là một lỗi 500 trong log và trong alert tỉ lệ lỗi, còn client không phân biệt được "không còn nữa" với "server hỏng".

Sửa: `orElseThrow(() -> new CommentNotFoundException(commentId))` như trước. Xem `Optional.get()` không kèm kiểm tra là dấu hiệu lỗi; exception của domain mới map đúng ra 404.
