# Email biên nhận bị gửi lại ở mỗi lần retry

`handle` gửi email trước rồi mới gọi API hoá đơn điện tử, và vòng retry lặp lại toàn bộ `handle`. Khi lời gọi hoá đơn lỗi thì email đã đi rồi, nên API trục trặc 2 phút là khách nhận 6 email "đã nhận thanh toán" giống hệt nhau. Redelivery còn cộng thêm: sau rebalance, record được consume lại từ đầu. Bước hoá đơn idempotent theo `paymentId`; bước email thì không, mà lại chạy trước bước hay lỗi.

Sửa: chỉ retry bước bị lỗi, và đặt side effect không hoàn tác được ở cuối, sau một bước kiểm trùng. Xuất hoá đơn trước (idempotent), rồi gửi email một lần, chặn bằng một row `receipt_sent` theo `paymentId` (insert, đã có thì bỏ qua), hoặc giao email cho outbox để retry không bao giờ gửi lại.
