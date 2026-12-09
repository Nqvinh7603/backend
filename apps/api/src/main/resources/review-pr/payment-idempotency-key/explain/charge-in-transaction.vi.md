# Transaction DB mở suốt lúc gọi cổng thanh toán

Trước PR, `pay` không có transaction, chỉ mượn connection lúc lưu. Giờ `@Transactional` giữ một connection từ câu query đầu tiên tới hết lời gọi HTTP sang cổng thanh toán: thường 1–3 giây, 30 giây khi bên đó chậm. Pool 10 connection, cổng chậm 20 giây, 10 khách đang thanh toán là cạn pool và mọi API khác timeout. "Commit cùng nhau" cũng không giữ được: commit lỗi sau khi đã charge thì tiền đã trừ, cả hai dòng rollback, lần retry sau charge thêm.

Sửa: không gọi hệ thống bên ngoài trong transaction DB. Chia ba bước: transaction ngắn claim key, gọi cổng thanh toán ngoài transaction, transaction ngắn thứ hai lưu payment và đánh dấu record `COMPLETED`.
