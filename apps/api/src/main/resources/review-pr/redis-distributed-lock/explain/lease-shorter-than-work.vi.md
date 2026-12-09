# Lease của lock ngắn hơn việc nó bảo vệ

`LOCK_LEASE` là 10 giây, nhưng khối được khoá gọi ngân hàng với `BANK_TIMEOUT` 30 giây. Pod A đang bận merchant 40 thì pod B lock merchant 42 ở giây 0. Ngân hàng chậm, lệnh chuyển của B mất 15 giây, key hết hạn ở giây 10. Giây 12 A tới merchant 42, lấy được lock, đọc đúng số dư cũ (B chưa gọi `recordPayout`) và trả thêm lần nữa. Không ai gia hạn lease.

Sửa: lease dài hơn trường hợp xấu nhất (timeout ngân hàng cộng ghi ledger, ví dụ 90 giây), hoặc gia hạn khi đang chạy như watchdog của Redisson. Chỉ lease thì không an toàn hẳn, nên làm việc chi trả lặp lại được: mã tham chiếu để ngân hàng chống trùng, hoặc fencing token kiểm tra khi ghi ledger.
