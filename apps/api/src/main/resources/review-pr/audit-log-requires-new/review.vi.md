**Request changes**: audit log, mục đích chính của PR, mất đúng các lần thất bại, và hai đường lỗi mới làm transaction commit hoặc rollback ngược với ý định.

**Chặn merge**
- `RefundService.java:45`, `:51`: `audit` gọi qua `this` nên `REQUIRES_NEW` bị bỏ qua; dòng `FAILED` rollback cùng refund.
- `WalletService.java:27`, `RefundService.java:32`: `WalletFrozenException` là checked nên Spring commit; refund thành `APPROVED` mà ví không được cộng tiền.

**Nên sửa**
- `RefundService.java:40` và `LoyaltyService.java:35`: exception đã đi qua proxy `@Transactional` của `LoyaltyService` nên transaction đã rollback-only; bắt lại vẫn ra `UnexpectedRollbackException` lúc commit.

**Điểm tốt**
- `revokePoints` bỏ qua đơn không có điểm thay vì ném lỗi, và thứ tự "đổi trạng thái, cộng ví, thu điểm" nằm trọn trong một transaction.

**Test nên thêm**
- Integration test không đặt `@Transactional` ở test: duyệt refund đã duyệt, sau khi request kết thúc vẫn còn đúng một dòng `FAILED`.
- Ví bị khoá: refund vẫn `PENDING`; khách đã tiêu điểm: refund vẫn duyệt được.
