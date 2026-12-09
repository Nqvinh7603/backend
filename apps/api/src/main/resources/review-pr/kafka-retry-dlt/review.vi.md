**Request changes.** Có retry và DLT là đúng hướng, nhưng tự làm chúng bằng tay trong listener biến một lần API hoá đơn chập chờn hằng ngày thành sự cố của cả consumer group và một loạt email trùng.

**Chặn merge**
- `PaymentSucceededListener.java:57`: `Thread.sleep` trên thread của consumer; tới 31 s mỗi record, nên khi API sập consumer vượt `max.poll.interval.ms`, bị đá khỏi group, và group rebalance liên tục.

**Nên sửa**
- `PaymentSucceededListener.java:63`: email biên nhận nằm trong khối được retry, trước bước hay lỗi; một lần trục trặc là khách nhận tới 6 email.
- `PaymentSucceededListener.java:68`: record sang DLT mất key, mất header và thông tin lỗi, và lệnh send không được chờ, nên ghi DLT lỗi là mất luôn payment.

**Điểm tốt**
- Tắt auto-commit và dùng `ack-mode: record`, nên offset chỉ commit sau khi record xử lý xong.
- Chỉ retry `EInvoiceUnavailableException`; payload không parse được thì đi thẳng sang DLT, không retry vô ích.

**Test nên thêm**
- Embedded Kafka, API hoá đơn sập 6 phút, hạ `max.poll.interval.ms`: assert không có rebalance và các payment khác vẫn được xử lý.
- API hoá đơn lỗi 2 lần rồi thành công: assert đúng một email biên nhận.
