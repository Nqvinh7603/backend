**Request changes.** Endpoint này chuyển tiền, mà hiện tại ai đăng nhập cũng rút được tiền của ví bất kỳ, và lỗi giữa chừng là mất tiền.

**Chặn merge**
- `WalletService.java:18` không có `@Transactional`: `save(from)` ở dòng 25 commit việc trừ tiền trước khi cộng ở dòng 27, lỗi ở giữa là mất tiền.
- `WalletService.java:19` lấy `fromWalletId` từ request mà không kiểm ví có thuộc người gọi hay không (IDOR).
- `TransferRequest.java:8` nhận `amount` âm hoặc bằng 0: `-500000` đảo chiều giao dịch, rút tiền của ví nhận.

**Nên sửa**
- `Wallet.java:19` lưu số dư bằng `double`: `0.7 + 0.1` ra `0.7999999999999999`, số dư vừa đủ bị từ chối và sai số cộng dồn.

**Điểm tốt**
- `Wallet.debit` chặn rút quá số dư ngay trong entity, nơi khác gọi cũng không bỏ qua được quy tắc này.
- Giao dịch được log kèm id hai ví và số tiền, tiện khi đối soát.

**Test nên thêm**
- Integration test cho bước cộng tiền ném lỗi: số dư ví gửi phải giữ nguyên.
- User A chuyển từ ví của user B nhận 404, và `amount = -1` nhận 400.
