Thêm idempotency cho `POST /api/payments`: client mobile hay retry khi mạng chập chờn, và đã có khách bị trừ tiền hai lần. Giờ client gửi header `Idempotency-Key`; request lặp lại với cùng key nhận lại đúng response cũ, không charge lần nữa.

**Thay đổi**
- `PaymentController` (PR #351 đã merge) đọc header `Idempotency-Key` bắt buộc, 1–64 ký tự, và truyền vào `pay`.
- Bảng `idempotency_record` (V14) lưu key và response JSON, có index trên `idempotency_key` để tra nhanh.
- `PaymentService.pay` tra key trước: có rồi thì trả response đã lưu, chưa có thì charge, lưu payment và lưu record.
- `pay` giờ là `@Transactional` để payment và idempotency record luôn commit cùng nhau.

**Kiểm thử**
- Integration test: gửi hai lần cùng key, gateway mock chỉ bị gọi một lần, hai response giống hệt nhau.
- Thiếu header thì nhận 400.
