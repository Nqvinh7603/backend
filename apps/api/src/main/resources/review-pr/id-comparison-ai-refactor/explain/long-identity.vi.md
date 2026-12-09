# So sánh id kiểu `Long` bằng `!=`

`getAuthorId()` và `user.id()` đều là object `Long`, nên `!=` so sánh tham chiếu chứ không so giá trị. `Long.valueOf` chỉ cache các số từ -128 đến 127: trong test, user seed có id 1 và 2 nên hai bên là cùng một object và kiểm tra đúng. Trên production, user 4812 sửa comment của chính mình: Hibernate và principal mỗi bên tạo một `Long(4812)` riêng, `!=` ra true, tác giả nhận 403. Mọi user có id từ 128 trở lên không sửa, không xoá được comment nào. Code cũ dùng `equals`, nên đây là lỗi do chính bản refactor gây ra.

Sửa: so sánh giá trị bằng `Objects.equals(comment.getAuthorId(), user.id())`, hoặc dùng kiểu nguyên thuỷ `long` trong `CurrentUser`. Thêm test với id lớn hơn 127, ví dụ 1000.
