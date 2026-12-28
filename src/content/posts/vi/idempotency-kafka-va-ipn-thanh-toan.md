---
title: "Idempotency phần 2: consumer Kafka, idempotent producer và IPN cổng thanh toán"
description: "8.000 khách nhận hai lần thông báo chuyển tiền, một đơn hàng được cộng điểm ba lần. Cả hai đều do message tới lại, chuyện mà Kafka và cổng thanh toán vẫn làm hằng ngày. Cách viết bên nhận để lần thứ hai không gây hại."
date: 2026-11-18
area: messaging
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [idempotent-consumer, kafka-producer, payment-ipn, transactional-outbox, reconciliation]
---

> Cụm bài **Idempotency**: [1. Khái niệm, API và database](/posts/idempotency-trong-he-thong-phan-tan) · **2. Kafka và IPN cổng thanh toán**

:::summary
Kafka và cổng thanh toán đều có lúc gửi lại một thứ bạn đã xử lý, và bên nhận phải tự nhận ra. Với consumer ghi database, lưu id message trong cùng transaction với phần nghiệp vụ. Với IPN, kiểm chữ ký, kiểm số tiền, rồi chỉ đổi trạng thái đơn khi nó đang chờ thanh toán. Idempotent producer của Kafka chỉ chặn được một phần nhỏ của chuyện này.
:::

::::sheet
### Consumer Kafka idempotent
Consumer **at-least-once** có thể nhận lại cùng message. Ghi dấu "đã xử lý" vào bảng **`processed_message`** trong **cùng transaction** với nghiệp vụ; commit offset sau.

```java
@KafkaListener(topics = "wallet-transactions")
@Transactional
public void on(FundTransferEvent e) {
    int fresh = jdbc.update("""
      INSERT INTO processed_message VALUES (?, ?)
      ON CONFLICT DO NOTHING""", GROUP, e.messageId());
    if (fresh == 0) return; // trùng: bỏ qua
    notifications.save(Notification.from(e));
}
```

### Khoá khử trùng phải ổn định
Producer retry ở tầng ứng dụng mà sinh **`message_id` mới** thì dedupe theo id không chặn được. Dùng **khoá nghiệp vụ** ổn định thay thế.

- Retry sinh event mới: id mới, lọt dedupe
- Khoá nghiệp vụ như `(user_id, request_id)`: chặn được
- Giữ dấu lâu hơn retention cộng cửa sổ replay
- Email, gọi API: chấp nhận trùng hoặc qua bảng việc

### Idempotent producer
**`enable.idempotence`** cho broker nhận ra batch gửi lại khi ack bị mất, nhờ **PID và sequence number**. Chỉ chống trùng do retry nội bộ của client, trong một session.

| Điều kiện | Giá trị |
| --- | --- |
| `acks` | `all` |
| `max.in.flight` | ≤ 5 |
| Mặc định bật | Từ Kafka 3.0 |

### IPN là nguồn sự thật
Cổng thanh toán báo kết quả qua hai đường. **IPN** gọi thẳng backend, có chữ ký, có thể gửi lại nhiều lần; **return URL** đi qua trình duyệt, chỉ để hiển thị.

```mermaid
sequenceDiagram
  participant B as Trình duyệt
  participant BE as Backend
  participant PG as Cổng thanh toán
  PG->>BE: IPN có chữ ký, có thể gửi lại
  BE-->>PG: mã đã nhận
  PG->>B: redirect về return URL
  B->>BE: hỏi trạng thái thật
```

### Handler IPN idempotent
Kiểm theo thứ tự, rồi cập nhật bằng **conditional update** theo state machine. Lần gửi lại trả "đã xác nhận", **không** trả lỗi.

- Xác minh chữ ký trước tiên
- So số tiền với đơn
- Chỉ chuyển từ `PENDING_PAYMENT`
- Job đối soát vá đơn bị lỡ IPN

### Ghi nhớ
- Dấu dedupe và nghiệp vụ commit cùng transaction.
- Khoá dedupe phải ổn định qua mọi lần retry.
- Idempotent producer chỉ chống retry nội bộ client.
- IPN là sự thật, return URL chỉ để hiển thị.
### Điểm phỏng vấn
- Consumer idempotent thế nào? → Insert dấu ON CONFLICT cùng transaction, commit offset sau.
- Vì sao không tin return URL? → Đi qua trình duyệt, sửa được, có thể không tới.
- Có exactly-once, sao vẫn idempotent? → Ghi DB, email nằm ngoài transaction Kafka.
### Lỗi thường gặp
- Dedupe theo `message_id` khi producer retry sinh message mới.
- Đặt `acks=1` mà không ghi rõ idempotence: bị tắt âm thầm.
- Trả lỗi cho IPN gửi lại khiến cổng gửi mãi.
::::

Một consumer Kafka lưu thông báo "chuyển tiền thành công" vào database rồi crash trước khi commit offset. Partition được giao cho pod khác, pod đó đọc lại từ offset cũ, và 8.000 khách nhận thông báo lần thứ hai. Người thì tưởng bị trừ tiền hai lần, người thì gọi tổng đài.

Cùng tháng, cổng thanh toán gửi kết quả của một đơn tới ba lần, handler cộng điểm thưởng cả ba.

Không bên nào làm sai. Kafka hứa giao ít nhất một lần, cổng thanh toán cũng gửi cho tới khi nghe được câu trả lời nó muốn. Việc nhận ra "cái này mình làm rồi" là của bên nhận.

## Ghi dấu chung một transaction

Muốn biết một message đã xử lý chưa thì phải ghi lại. Chỗ dễ sai là ghi ở đâu và lúc nào. Kiểm trước, xử lý, rồi ghi dấu ở một transaction khác thì vẫn còn khe: crash ở giữa là lần sau làm lại. Dấu và phần nghiệp vụ phải cùng xong hoặc cùng không.

```java
@KafkaListener(topics = "wallet-transactions", groupId = "notification")
@Transactional
public void onFundTransfer(FundTransferEvent event) {
    int fresh = jdbc.update("""
        INSERT INTO processed_message (consumer_group, message_id) VALUES ('notification', ?)
        ON CONFLICT DO NOTHING""", event.messageId());
    if (fresh == 0) return;                       // đã xử lý: bỏ qua, offset vẫn commit
    notificationRepository.save(Notification.from(event));
}
// Crash trước commit offset: message tới lại, INSERT đụng khoá chính, bỏ qua.
```

Bảng `processed_message` có khoá chính là `(consumer_group, message_id)`, để hai group đọc cùng topic không giẫm lên nhau. Message tới lần hai thì `INSERT` không thêm dòng nào, hàm trả về, offset vẫn được commit. Giữ các dòng này lâu hơn thời hạn lưu của topic, cộng thêm khoảng thời gian bạn có thể muốn đọc lại, rồi xoá theo lô.

Cách này chỉ bao được những gì nằm trong database. Email hay lời gọi API đã đi rồi thì không rollback được. Email "đơn đã giao" tới hai lần cũng chẳng chết ai, cứ chấp nhận. Hoàn tiền thì khác: ghi nó thành một dòng trong bảng việc cần làm, để một worker gọi API kèm idempotency key cố định của dòng đó.

## Cùng một giao dịch, hai message_id

Chống trùng theo `message_id` có một lỗ. Bên gửi gặp timeout, tự gọi lại hàm gửi, và hàm đó sinh một id mới. Với consumer, đây là hai message khác nhau. Vì vậy id phải sinh một lần rồi lưu cùng dữ liệu, chẳng hạn ngay trong dòng outbox. Có sẵn khoá nghiệp vụ như mã giao dịch thì dùng luôn khoá đó.

Kafka có một tính năng tên nghe như đã lo chuyện này là idempotent producer. Broker ghi xong mà ack bị mất, producer gửi lại, broker nhìn số thứ tự của batch và biết mình đã ghi rồi. Nó bật mặc định từ Kafka 3.0. Nhưng nó chỉ nhận ra lần gửi lại do chính client tự làm. Code của bạn gọi `send()` hai lần, hay producer khởi động lại, thì với broker đó là record mới.

## IPN gửi ba lần, cộng điểm một lần

Cổng thanh toán kiểu VNPay báo kết quả qua hai đường. Return URL đưa khách quay về web, đi qua trình duyệt nên khách sửa được, và khách đóng tab là không tới. IPN thì cổng gọi thẳng vào backend của bạn, có chữ ký. Tin vào IPN. Return URL chỉ để mở trang rồi hỏi backend xem đơn thế nào.

```java
@GetMapping("/payment/ipn")
public IpnReply ipn(@RequestParam Map<String, String> params) {
    if (!signature.verify(params)) return IpnReply.INVALID_CHECKSUM;          // chữ ký trước tiên
    Order order = orders.findByTxnRef(params.get("txn_ref")).orElse(null);
    if (order == null) return IpnReply.ORDER_NOT_FOUND;
    if (order.amountMinor() != Long.parseLong(params.get("amount"))) return IpnReply.INVALID_AMOUNT;
    if (order.isFinal()) return IpnReply.ALREADY_CONFIRMED;                 // lần gửi lại
    boolean ok = "00".equals(params.get("response_code"));
    int changed = ok ? orders.markPaid(order.id(), params.get("gateway_txn_no"))   // WHERE status = 'PENDING_PAYMENT'
                     : orders.markFailed(order.id(), params.get("response_code"));
    return changed == 1 ? IpnReply.CONFIRMED : IpnReply.ALREADY_CONFIRMED;
}
```

Thứ tự kiểm có lý do. Chưa đúng chữ ký thì mọi tham số khác đều có thể là giả. Số tiền phải khớp với đơn trong database, nếu không người ta trả 10.000 đồng cho đơn 1 triệu. Sau đó mới tới trạng thái.

Hai IPN có thể tới cùng một lúc và cùng qua được dòng `isFinal()`. Lúc đó câu `UPDATE ... WHERE status = 'PENDING_PAYMENT'` phân xử: một cái đổi được một dòng, cái kia được 0. Cộng điểm, gửi mail, hay bất cứ việc gì chỉ được làm một lần thì làm khi `changed == 1`, trong cùng transaction.

Lần gửi lại phải nhận mã "đã xác nhận" theo đúng tài liệu của cổng. Trả lỗi thì nó tưởng bạn chưa nhận được và gửi tiếp.

Cũng có khi IPN không bao giờ tới, chẳng hạn server đang deploy đúng lúc cổng gọi. Cần một job tìm những đơn `PENDING_PAYMENT` đã quá vài phút, gọi API tra cứu của cổng rồi đi qua đúng hàm cập nhật ở trên. Quá hạn thanh toán thì chuyển `EXPIRED`. Tiền về sau khi đơn đã hết hạn lại là một chuyện khác, có trong [bài về IPN tới muộn](https://steelreed.com/posts/thanh-toan-ipn-muon-va-doi-soat/).

## Bài tập

### Bài 1: Producer cấu hình "cho nhanh"

AI đưa cấu hình `acks=1`, `retries=10`, `max.in.flight.requests.per.connection=10`, `enable.idempotence=false`, message không có key. Nó nói dòng `enable.idempotence=false` là để producer khởi động được. Có đúng không, cấu hình này có rủi ro gì, và bạn sửa ra sao?

::::deep[Lời giải Bài 1]
Đúng là bỏ dòng đó đi thì producer của Kafka 4 không khởi động: `To use the idempotent producer, max.in.flight.requests.per.connection must be set to at most 5. Current value is 10.` Lỗi này đang nhắc bạn hạ số 10 xuống, tắt idempotence là dập chuông báo cháy.

Rủi ro: ack mất thì gửi lại tạo record trùng, và nhiều request đang bay cùng lúc nên gửi lại còn làm đảo thứ tự. `acks=1` mất dữ liệu khi leader chết trước lúc follower kịp chép. Không có key thì event của một tài khoản nằm rải ở nhiều partition.

Sửa: `enable.idempotence=true`, `acks=all`, bỏ dòng `max.in.flight` để dùng mặc định 5, key là `account_id`. Nên ghi rõ `enable.idempotence=true`, vì nếu không ghi mà ai đó đặt `acks=1` thì nó tự tắt và chỉ để lại một dòng log. Consumer vẫn phải chống trùng.
::::

### Bài 2: Ba lần +5000 điểm

Log có 3 dòng `IPN received` cho cùng `txn_ref=ORD-88`, cách nhau 30 giây, sau mỗi dòng là `points +5000`. Lần 2 và 3 handler trả HTTP 200 với body `{"status":"error","msg":"order already paid"}`. Có hai lỗi ở đây. Tìm và sửa.

::::deep[Lời giải Bài 2]
Lỗi đầu là cộng điểm trước khi kiểm trạng thái đơn, nên lần nào tới cũng cộng. Lỗi thứ hai là câu trả lời cho lần gửi lại: body báo lỗi, cổng hiểu là chưa xong và gửi tiếp.

Sửa: kiểm trạng thái và chạy câu update có điều kiện trước, cộng điểm trong cùng transaction và chỉ khi `changed == 1`. Lần gửi lại trả mã "đã xác nhận" theo tài liệu của cổng. Thêm unique `(order_id)` trên bảng cộng điểm, lỡ sau này có ai sửa hỏng handler thì database vẫn chặn.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| redelivery | /ˌriː.dɪˈlɪv.ər.i/ | giao lại | "A rebalance can cause redelivery of messages that were already processed." |
| sequence number | /ˈsiː.kwəns ˈnʌm.bər/ | số thứ tự | "The broker drops a batch whose sequence number it has already seen." |
| transactional outbox | /trænˈzæk.ʃən.əl ˈaʊt.bɑːks/ | bảng outbox trong transaction | "We publish events through a transactional outbox to avoid dual writes." |
| reconciliation | /ˌrek.ənˌsɪl.iˈeɪ.ʃən/ | đối soát | "A reconciliation job queries the gateway for orders stuck in pending." |
| source of truth | /sɔːrs əv truːθ/ | nguồn sự thật | "The IPN is the source of truth; the return URL is only for display." |
| state machine | /steɪt məˈʃiːn/ | máy trạng thái | "Final states in the state machine can never be overwritten." |
| deduplication | /diːˌduː.plɪˈkeɪ.ʃən/ | khử trùng lặp | "Deduplication happens in the same transaction as the business write." |
| idempotent | /ˌaɪ.dəmˈpoʊ.tənt/ | chạy nhiều lần như một lần | "The handler is idempotent, so redelivered messages are harmless." |
| consumer group | /kənˈsuː.mər ɡruːp/ | nhóm consumer chia nhau partition | "Each consumer group keeps its own offsets and its own dedupe table." |
| in-flight request | /ɪn flaɪt rɪˈkwest/ | request đang bay, chưa có ack | "With idempotence on, up to five in-flight requests still keep ordering." |
