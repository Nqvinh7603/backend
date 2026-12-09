**Request changes**: `@Version` là hướng đúng, nhưng vòng retry nằm trong cùng transaction nên request bị xung đột không bao giờ thành công: nó đốt hàng trăm câu UPDATE thất bại rồi trả 409 "hết lượt" cho voucher vẫn còn lượt.

**Chặn merge**
- `VoucherService.java:33`, `:39`: retry trong cùng `@Transactional`; `findById` trả lại entity cũ từ persistence context, transaction đã rollback-only, nên không lần thử nào thành công.

**Nên sửa**
- `VoucherService.java:31`: `while (true)` không giới hạn số lần, không backoff; dưới tải cao retry dồn dập vào đúng dòng đang tranh chấp.
- `VoucherService.java:28` và `V31__voucher_version_and_redemption_index.sql:5`: kiểm tra "đã dùng chưa" rồi mới insert, index không unique; bấm hai lần là dùng voucher hai lần.

**Điểm tốt**
- `@Version` trên `Voucher` chặn đúng lost update cũ, controller map lỗi nghiệp vụ sang 409/404 bằng `ProblemDetail`, và cột `version` thêm với default hằng số nên không phải rewrite bảng.

**Test nên thêm**
- Integration test không đặt `@Transactional` ở test: 50 thread cùng dùng voucher còn 10 lượt; mọi request kết thúc trong vài giây, đúng 10 thành công, `remaining = 0`.
- Hai request song song của cùng user: chỉ một dòng `voucher_redemption`.
