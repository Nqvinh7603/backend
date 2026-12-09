Bộ phận đối soát cần audit log cho mọi lần admin duyệt hoàn tiền, kể cả lần thất bại. PR này ghi audit, thu hồi điểm thưởng của đơn khi hoàn tiền, và chặn hoàn tiền vào ví đang bị khoá.

**Thay đổi**
- `RefundService.approve` ghi `refund_audit` với kết quả `APPROVED` hoặc `FAILED` (kèm lý do).
- `audit` chạy `REQUIRES_NEW`: transaction riêng, nên bản ghi `FAILED` vẫn còn khi việc hoàn tiền rollback.
- `LoyaltyService.revokePoints` thu hồi điểm của đơn. Điểm đã tiêu hết thì bỏ qua và ghi warn: không vì điểm mà chặn hoàn tiền.
- `WalletService.credit` ném `WalletFrozenException` (checked, để nơi gọi buộc phải xử lý) khi ví bị khoá; controller trả 409.

**Kiểm thử**
- Duyệt refund hợp lệ: ví được cộng tiền, điểm bị trừ, có một dòng audit `APPROVED`.
- Duyệt refund đã duyệt rồi: nhận 409, có dòng audit `FAILED`.
