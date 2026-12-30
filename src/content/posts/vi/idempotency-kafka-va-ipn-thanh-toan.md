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
### Consumer Kafka idempotent với bảng processed_message
Consumer **at-least-once** có thể nhận lại message đã xử lý. Ta lưu id message vào `processed_message` cùng transaction với nghiệp vụ, rồi mới commit offset.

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

### Khoá chống trùng cố định khi producer gửi lại
Bên gửi tạo `message_id` mới khi gửi lại thì consumer không nhận ra message trùng. Hãy sinh id một lần rồi lưu lại, hoặc dùng **khoá nghiệp vụ**.

- Id trong dòng outbox không đổi khi gửi lại
- Khoá nghiệp vụ có thể là mã giao dịch
- Giữ id lâu hơn retention cộng thời gian đọc lại
- Email chấp nhận trùng, hoàn tiền thì qua bảng việc

### Idempotent producer của Kafka
Khi ack bị mất, **idempotent producer** giúp broker nhận ra batch gửi lại nhờ PID và sequence number. Nó không chặn được trùng khi code gọi `send()` hai lần hay producer khởi động lại.

| Điều kiện | Giá trị |
| --- | --- |
| `acks` | `all` |
| `max.in.flight` | ≤ 5 |
| Mặc định bật | Từ Kafka 3.0 |

### IPN và return URL của cổng thanh toán
Cổng thanh toán gọi **IPN** thẳng tới backend, có chữ ký và có thể gửi lại, nên ta cập nhật đơn theo IPN. Return URL đi qua trình duyệt nên chỉ để hiển thị.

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

### Handler IPN với câu UPDATE có điều kiện
Handler kiểm chữ ký và số tiền, rồi chỉ cập nhật đơn đang chờ thanh toán. IPN gửi lại thì nhận mã "đã xác nhận", không nhận mã lỗi.

- Kiểm chữ ký trước tiên
- So số tiền với đơn
- Chỉ đổi trạng thái từ `PENDING_PAYMENT`
- Job đối soát cập nhật đơn thiếu IPN

### Ghi nhớ
- Id message và phần nghiệp vụ commit cùng transaction.
- Khoá chống trùng không đổi qua mọi lần gửi lại.
- Idempotent producer chỉ nhận ra lần gửi lại của client.
- Cập nhật đơn theo IPN, return URL chỉ để hiển thị.
### Điểm phỏng vấn
- Làm consumer idempotent thế nào? → Lưu id cùng transaction với nghiệp vụ, commit offset sau.
- Vì sao không tin return URL? → Khách sửa được, và đóng tab thì nó không tới.
- Có exactly-once, sao vẫn cần idempotent? → Database và email nằm ngoài transaction Kafka.
### Lỗi thường gặp
- Chống trùng theo `message_id` khi bên gửi tạo id mới mỗi lần.
- Đặt `acks=1` mà thiếu `enable.idempotence=true` nên idempotence tự tắt.
- Trả lỗi cho IPN gửi lại nên cổng gửi tiếp.
::::

Một consumer Kafka lưu thông báo "chuyển tiền thành công" rồi crash trước khi commit offset. Pod khác đọc lại từ offset cũ, và 8.000 khách nhận thông báo lần thứ hai. Cùng tháng, cổng thanh toán gửi kết quả một đơn tới ba lần, handler cộng điểm thưởng cả ba. Cả hai bên gửi đều chạy đúng thiết kế, nên bên nhận phải tự biết message nào mình đã xử lý.

## Lưu message_id trong cùng transaction với nghiệp vụ

**Lưu id của message và phần nghiệp vụ phải cùng commit hoặc cùng rollback, nếu không thì app crash ở giữa là làm lại lần nữa.**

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

- Khoá chính là `(consumer_group, message_id)`, để hai group đọc cùng topic không ảnh hưởng nhau.
- Giữ các dòng này lâu hơn thời hạn lưu của topic cộng khoảng thời gian có thể muốn đọc lại, rồi xoá theo lô.

Email hay lời gọi API đã đi thì không rollback được. Email "đơn đã giao" tới hai lần thì chấp nhận được. Hoàn tiền thì ghi thành một dòng trong bảng việc cần làm, worker gọi API kèm idempotency key cố định của dòng đó.

## Giữ message_id cố định khi producer gửi lại

**Sinh id một lần rồi lưu cùng dữ liệu, vì gửi lại với id mới thì consumer coi là hai message khác nhau.**

Lưu id ngay trong dòng outbox, hoặc dùng luôn khoá nghiệp vụ như mã giao dịch. Idempotent producer của Kafka, bật mặc định từ 3.0, chỉ chặn được một phần:

| Tình huống | Broker nhận ra trùng? |
| --- | --- |
| Ack bị mất, client tự gửi lại batch | Có, nhờ số thứ tự của batch |
| Code gọi `send()` hai lần | Không |
| Producer khởi động lại | Không |

## Xử lý IPN gửi nhiều lần bằng UPDATE có điều kiện

**Cập nhật đơn theo IPN, và chỉ đổi trạng thái khi đơn đang chờ thanh toán.**

| | Return URL | IPN |
| --- | --- | --- |
| Đường đi | Qua trình duyệt của khách | Cổng gọi thẳng backend, có chữ ký |
| Rủi ro | Khách sửa được, đóng tab là không tới | Có thể gửi lại nhiều lần |
| Dùng để | Mở trang rồi hỏi backend trạng thái đơn | Cập nhật đơn |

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

1. Kiểm chữ ký trước, vì chưa đúng chữ ký thì mọi tham số đều có thể là giả.
2. So số tiền với đơn, nếu không người ta trả 10.000 đồng cho đơn 1 triệu.
3. Đổi trạng thái bằng `UPDATE ... WHERE status = 'PENDING_PAYMENT'`. Hai IPN tới cùng lúc thì chỉ một câu đổi được dòng.
4. Cộng điểm chỉ khi `changed == 1`, trong cùng transaction. Email thì ghi vào bảng việc cần làm để worker gửi sau.
5. Lần gửi lại nhận mã "đã xác nhận". Trả lỗi thì cổng gửi tiếp.

IPN có khi không bao giờ tới. Cần một job tìm đơn `PENDING_PAYMENT` đã quá vài phút, gọi API tra cứu của cổng rồi đi qua đúng hàm cập nhật ở trên. Quá hạn thanh toán thì chuyển `EXPIRED`.

Tiền về sau khi đơn hết hạn cần xử lý riêng, xem [bài về IPN tới muộn](https://steelreed.com/posts/thanh-toan-ipn-muon-va-doi-soat/).

## Bài tập

### Bài 1: Kafka producer với acks=1 và enable.idempotence=false

AI đưa cấu hình `acks=1`, `retries=10`, `max.in.flight.requests.per.connection=10`, `enable.idempotence=false`, message không có key. Nó nói dòng `enable.idempotence=false` là để producer khởi động được. Có đúng không, cấu hình này có rủi ro gì, và bạn sửa ra sao?

::::deep[Lời giải Bài 1]
Đúng là bỏ dòng đó đi thì producer của Kafka 4 không khởi động: `To use the idempotent producer, max.in.flight.requests.per.connection must be set to at most 5. Current value is 10.` Lỗi này yêu cầu bạn giảm số 10 xuống. Tắt idempotence chỉ làm mất thông báo lỗi, còn rủi ro vẫn nguyên.

Rủi ro: ack mất thì gửi lại tạo record trùng, và nhiều request được gửi cùng lúc khi chưa có ack nên gửi lại còn làm đảo thứ tự. `acks=1` mất dữ liệu khi leader chết trước lúc follower kịp chép. Không có key thì event của một tài khoản nằm rải ở nhiều partition.

Sửa: `enable.idempotence=true`, `acks=all`, bỏ dòng `max.in.flight` để dùng mặc định 5, key là `account_id`. Nên ghi rõ `enable.idempotence=true`, vì nếu không ghi mà ai đó đặt `acks=1` thì nó tự tắt và chỉ để lại một dòng log. Consumer vẫn phải chống trùng.
::::

### Bài 2: IPN gửi ba lần làm cộng điểm ba lần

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
| in-flight request | /ɪn flaɪt rɪˈkwest/ | request đã gửi, chưa có ack | "With idempotence on, up to five in-flight requests still keep ordering." |
