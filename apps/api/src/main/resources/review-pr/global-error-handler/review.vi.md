**Request changes.** Handler bắt-tất-cả biến lỗi của client thành 500, lộ cấu trúc bên trong cho người gọi và giấu lỗi thật khỏi log của chính mình; từng lỗi chưa tới mức chặn merge, nhưng gộp lại thì lỗi vừa sai vừa không nhìn thấy được.

**Nên sửa**
- `GlobalExceptionHandler.java:31` bắt `Exception`, nên lỗi validation, 405, route không tồn tại và bị `@PreAuthorize` từ chối đều thành 500.
- `GlobalExceptionHandler.java:35` và `:37` gửi `e.getMessage()` cùng stack trace cho client (câu SQL, tên bảng, host); `ApiError.java:6` biến `trace` thành một phần contract công khai.
- `GlobalExceptionHandler.java:33` chỉ log message ở mức DEBUG, nên trên production một lỗi 500 không để lại dòng log hay stack trace nào.

**Điểm tốt**
- Map `INSUFFICIENT_STOCK` sang 409 là đúng status cho xung đột nghiệp vụ, mã lỗi là chuỗi cố định để frontend rẽ nhánh.
- `@JsonInclude(NON_NULL)` giữ nguyên các response cũ.

**Test nên thêm**
- `@WebMvcTest` gửi body sai mong nhận 400 kèm lỗi từng field, gọi GET vào route chỉ có POST mong nhận 405.
- Controller ném `RuntimeException` trả body không chứa nội dung exception, và bắt được một dòng log ERROR có stack trace.
