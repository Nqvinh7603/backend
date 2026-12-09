Khi payment-service phát `payment.succeeded`, billing cần gửi email biên nhận cho khách và xuất hoá đơn điện tử lên hệ thống của cơ quan thuế. PR này thêm consumer cho topic đó.

**Thay đổi**
- `PaymentSucceededListener`: gửi biên nhận rồi gọi `InvoiceService.issueInvoice` (đã idempotent theo `paymentId`).
- API hoá đơn điện tử hay chập chờn vài phút mỗi ngày, nên listener tự retry với exponential backoff 1, 2, 4, 8, 16 s; quá 6 lần thì đẩy message sang `payment.succeeded.DLT` để không mất. Payload không parse được thì sang DLT ngay.
- `ack-mode: record`, tắt auto-commit: offset chỉ commit sau khi một record xử lý xong.

**Kiểm thử**
- Gửi 100 event vào Kafka local: 100 email (MailHog) và 100 hoá đơn trên sandbox.
- Mock API hoá đơn lỗi 2 lần rồi thành công: hoá đơn vẫn được xuất, không vào DLT.
