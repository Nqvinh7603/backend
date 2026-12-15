Trong đợt flash sale 11.11, voucher `SALE50` (1.000 lượt) bị dùng 1.037 lần: hai request đọc cùng `remaining` rồi ghi đè nhau. PR này thêm optimistic locking và tự retry khi xung đột, nên người dùng không thấy lỗi. Thêm luôn quy tắc mỗi người chỉ được dùng mỗi voucher một lần.

**Thay đổi**
- `Voucher` có cột `@Version`; update nào dựa trên phiên bản cũ sẽ thất bại thay vì ghi đè `remaining`.
- `VoucherService.redeem` bắt `ObjectOptimisticLockingFailureException` và thử lại với dữ liệu mới, tới khi thành công hoặc voucher hết lượt.
- Kiểm tra user đã dùng voucher chưa, rồi mới trừ lượt.
- `VoucherController`: `POST /api/vouchers/{id}/redemptions` để app dùng voucher trực tiếp (trước chỉ checkout gọi), hết lượt hay đã dùng trả 409.
- V31: thêm cột `version` và index `(voucher_id, user_id)` cho phép kiểm tra trên.

**Kiểm thử**
- Unit test: voucher còn 1 lượt, lần dùng thứ hai ném `VoucherExhaustedException`; user dùng lần hai ném `AlreadyRedeemedException`.
- Test `@Version`: sửa cùng một voucher từ hai `EntityManager`, lần flush thứ hai ném `OptimisticLockException`.
