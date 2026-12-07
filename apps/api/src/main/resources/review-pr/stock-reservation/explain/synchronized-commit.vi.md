# synchronized nhả khoá trước khi transaction commit

`@Transactional` chạy trong proxy của Spring: proxy mở transaction, gọi `reserve`, rồi commit sau khi method trả về. `synchronized` chỉ giữ monitor của bean trong lúc method chạy, nên khoá được nhả trước commit. Request thứ hai vào ngay, đọc tồn (READ COMMITTED chưa thấy thay đổi chưa commit) và vẫn bán lố.

Kể cả đúng thứ tự thì `synchronized` chỉ khoá trong một JVM: chạy 2 pod là hai monitor riêng. Nó còn xếp hàng mọi lần đặt của mọi sản phẩm qua một khoá, mỗi request chờ khoá vẫn giữ một connection DB đã mở.

Sửa: bỏ `synchronized`, dựa vào DB (câu update có điều kiện, `@Version` hoặc khoá dòng). Khoá phải sống tới lúc commit, và mọi instance đều phải thấy cùng một khoá.
