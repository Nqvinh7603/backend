# Không chặn số tiền âm hay bằng 0

Hai id có `@NotNull` nhưng `amount` không có ràng buộc nào. Gửi `amount = -500000`: `debit(-500000)` qua được kiểm tra `balance < amount` và làm số dư người gửi tăng, `credit(-500000)` trừ tiền ví nhận. Người gọi API rút được tiền của ví bất kỳ chỉ bằng một request. `amount = 0` thì tạo giao dịch rác. Chuyển cho chính mình (`fromWalletId == toWalletId`) còn có thể tạo ra tiền: chạy ngoài request web hoặc tắt open-in-view thì hai lần `findById` trả hai object khác nhau, `save(to)` ghi đè bằng bản cũ cộng thêm số tiền.

Sửa: `@Positive` (hoặc `@DecimalMin("1")` với `BigDecimal`) trên `amount`, `@Valid` ở controller, và kiểm thêm trong domain (`debit` / `credit` ném lỗi khi số tiền không dương) vì service còn được gọi từ chỗ khác ngoài HTTP. Chặn luôn `fromWalletId == toWalletId`.
