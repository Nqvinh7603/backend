**Request changes.** Cache-aside là đúng pattern cho trang này, nhưng nhánh miss không được bảo vệ: hot key vừa mất là mọi request đồng thời dồn vào Postgres.

**Chặn merge**
- `ProductQueryService.java:39`: miss không có single-flight; sản phẩm flash sale 3.000 req/s gửi hàng trăm query nặng giống nhau trong lúc một lần reload đang chạy, làm cạn connection pool.

**Nên sửa**
- `ProductQueryService.java:41`: marker `NOT_FOUND` không có TTL; sản phẩm bị hỏi trước khi tồn tại sẽ vẫn 404 sau khi được tạo.
- `ProductAdminService.java:24`: key bị xoá trong transaction, trước commit; một lần miss chen vào sẽ ghi lại giá cũ.
- `ProductQueryService.java:30` và `:44`: lỗi Redis ném thẳng ra ngoài, nên Redis sập là trang sản phẩm sập theo dù DB vẫn ổn.
- `ProductQueryService.java:44`: entry ghi không có TTL, nên lần invalidate nào bị sót là sai vĩnh viễn.

**Điểm tốt**
- Xoá key khi cập nhật (thay vì ghi giá trị mới) là lựa chọn invalidate đúng.
- `KEY_PREFIX` dùng chung cho cả hai service, nên phía đọc và phía ghi không lệch key.

**Test nên thêm**
- Xoá một hot key, bắn 200 lời gọi `getProduct` đồng thời, assert `findDetailById` chỉ chạy một lần.
- Testcontainers Redis + Postgres: cập nhật giá trong lúc một reader chen giữa trước commit; assert cache cuối cùng có giá mới.
