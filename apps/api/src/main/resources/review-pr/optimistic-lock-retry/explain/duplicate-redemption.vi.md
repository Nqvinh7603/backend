# Kiểm tra "đã dùng chưa" rồi mới ghi, không có unique

`existsByVoucherIdAndUserId` rồi `save` là check-then-act. User bấm "Dùng voucher" hai lần cách nhau 50 ms: request A và B đều chạy `exists`, đều thấy chưa có. A trừ lượt, insert redemption, commit. B tới `findById` sau khi A đã commit nên đọc voucher version mới, update thành công, insert redemption thứ hai. User được giảm giá hai lần. `@Version` chỉ bảo vệ cột `remaining`, không bảo vệ quy tắc mỗi người một lần. Index `(voucher_id, user_id)` không unique nên DB nhận cả hai dòng.

Sửa: để DB giữ quy tắc: `CREATE UNIQUE INDEX ... ON voucher_redemption (voucher_id, user_id)`. Insert trùng sẽ ném `DataIntegrityViolationException`, map sang `AlreadyRedeemedException` (409). Câu `exists` vẫn giữ được để báo lỗi sớm, nhưng không còn là thứ đảm bảo tính đúng.
