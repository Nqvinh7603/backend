Cho phép người dùng chuyển tiền từ ví của mình sang ví khác.

**Thay đổi**
- Entity `Wallet` với `debit` / `credit`; `debit` từ chối khi số dư không đủ.
- `TransferRequest` có validate id ví.
- `WalletService.transfer`: tìm hai ví, trừ ví gửi, cộng ví nhận, lưu cả hai và ghi log.

**Kiểm thử**
- Unit test: chuyển 50.000 từ ví 100.000, số dư còn 50.000; ví thiếu tiền ném `InsufficientBalanceException`.
