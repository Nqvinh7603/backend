---
title: "Idempotency phần 2: consumer Kafka, idempotent producer và IPN cổng thanh toán"
description: "Idempotency ở tầng messaging và thanh toán: consumer Kafka khử trùng bằng bảng processed_message, idempotent producer (PID, sequence, max.in.flight ≤ 5) và giới hạn của nó, handler IPN kiểu VNPay theo state machine, đối soát, và bảng tổng hợp lưu gì, giữ bao lâu ở từng tầng."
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
```mermaid
flowchart TB
  M["Message / IPN tới lại"] --> D{"Khoá đã có?"}
  D -->|"chưa"| W["Ghi dấu + nghiệp vụ<br/>cùng transaction"]
  D -->|"rồi"| S["Bỏ qua, trả 'đã xác nhận'"]
  W --> C["Commit offset / trả mã đã nhận"]
```

- Consumer khử trùng bằng bảng `processed_message`: INSERT `ON CONFLICT DO NOTHING` **cùng transaction** với nghiệp vụ, commit offset sau.
- Producer retry ở tầng ứng dụng mà sinh `message_id` mới thì dedupe theo id thua; dùng khoá nghiệp vụ ổn định.
- **Idempotent producer** (PID + sequence) chỉ chống trùng do retry nội bộ của client, trong một session; cần `acks=all`.
- **IPN** là nguồn sự thật, return URL chỉ để hiển thị, job đối soát vá đơn bị lỡ.
- Handler IPN: chữ ký → số tiền → chỉ chuyển từ `PENDING_PAYMENT`; lần gửi lại trả "đã xác nhận".

**Đọc tiếp nếu:** bạn viết consumer Kafka ghi DB, hoặc tích hợp cổng thanh toán có callback.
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

## 1. Vấn đề

Consumer Kafka crash sau khi ghi thông báo nhưng trước khi commit offset; sau rebalance, **8.000 khách** nhận thông báo "chuyển tiền thành công" hai lần. Cùng tháng, cổng thanh toán gửi lại IPN ba lần cho một đơn, và handler cộng điểm thưởng ba lần.

## 2. Ý chính

Mọi kênh đều là **at-least-once**: Kafka giao lại khi crash trước commit offset hay khi rebalance; cổng thanh toán gửi lại IPN tới khi nhận đúng mã phản hồi. Vậy bên nhận phải tự khử trùng, bằng một khoá ghi **cùng transaction** với thay đổi nghiệp vụ.

| Chỗ trùng | Khoá khử trùng | Trả cho lần lặp |
| --- | --- | --- |
| Consumer Kafka | `(consumer_group, message_id)` hoặc id nghiệp vụ | bỏ qua, commit offset |
| Producer retry khi ack mất | PID + sequence (broker tự lo) | broker ack thành công, không ghi lại |
| IPN cổng thanh toán | trạng thái đơn + mã giao dịch của cổng | "đã xác nhận" |
| Message cũ tới sau message mới | `version` hoặc `event_time` | bỏ qua bản cũ |

### 2.1 Idempotent producer chặn được gì?

Broker ghi xong batch nhưng ack mất, producer retry: không có idempotence thì ghi **hai lần**. Với `enable.idempotence=true`, broker nhớ sequence cuối của mỗi (PID, partition) và bỏ batch đã thấy. Bật mặc định từ Kafka 3.0, cần `acks=all` và `max.in.flight.requests.per.connection ≤ 5`.

Nó **không** chặn: ứng dụng tự gọi `send()` hai lần, outbox publish lại, restart producer (PID mới). Consumer vẫn phải dedupe.

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Bảng `processed_message` | consumer ghi DB | side effect ra ngoài DB (email, API) |
| Bảng "việc cần làm" + worker | side effect có tiền, không được lặp | việc vô hại khi lặp |
| Chấp nhận trùng | email "đơn đã giao" tới hai lần cũng không sao | hoàn tiền, cộng điểm |

## 3. Trong Java

Dedupe và nghiệp vụ trong một transaction của DataSource.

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

Primary key `(consumer_group, message_id)`. Giữ bảng lâu hơn retention của topic cộng thời gian replay tối đa, xoá theo lô. Ngôn ngữ khác: cùng mẫu trong Go (`sarama`, `franz-go`) hay Node.js (`kafkajs`): ghi dấu và nghiệp vụ trong một transaction DB.

::::deep[Handler IPN idempotent]
Cổng kiểu redirect (VNPay và tương tự) báo kết quả qua hai đường. **IPN** gọi thẳng backend, có chữ ký, là nguồn sự thật. **Return URL** đi qua trình duyệt, sửa được, tab có thể bị đóng: frontend chỉ dùng nó để hỏi backend trạng thái thật.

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

- Conditional update làm trọng tài khi hai IPN tới cùng lúc; unique mã giao dịch của cổng là lớp chặn cuối.
- Lần gửi lại phải nhận "đã xác nhận", không phải lỗi, không thì cổng gửi mãi.
- IPN không tới: job đối soát gọi API truy vấn của cổng cho đơn `PENDING_PAYMENT` quá N phút; quá hạn thì `EXPIRED`.
::::

## 4. Làm việc với AI

**Giao cho AI:** listener, bảng dedupe, test Testcontainers giao cùng message hai lần, test IPN gửi lại song song.

**Tự kiểm trong code AI viết:**

- [ ] Dedupe nằm cùng transaction với nghiệp vụ, không phải check rồi insert ở hai transaction.
- [ ] `message_id` sinh một lần và lưu cùng bản ghi outbox, hoặc dùng khoá nghiệp vụ.
- [ ] Producer ghi rõ `enable.idempotence=true` và `acks=all`.
- [ ] Handler IPN kiểm chữ ký và số tiền trước mọi thứ; chỉ chuyển từ `PENDING_PAYMENT`.
- [ ] Lần IPN gửi lại trả mã "đã xác nhận" đúng spec của cổng.

## 5. Bài tập

### Bài 1: Duyệt cấu hình producer

AI cấu hình producer "cho nhanh": `acks=1`, `retries=10`, `max.in.flight.requests.per.connection=10`, không đặt `enable.idempotence`, gửi message không key. Nêu rủi ro và sửa.

::::deep[Lời giải Bài 1]
- `acks=1` và `max.in.flight=10` làm idempotence **âm thầm tắt**; retry khi ack mất tạo bản ghi trùng. (Đặt rõ `enable.idempotence=true` cùng `acks=1` thì báo `ConfigException` khi khởi động: đó là lý do nên ghi rõ.)
- In-flight > 1 không có idempotence thì retry có thể ghi lệch thứ tự.
- `acks=1` mất dữ liệu nếu leader chết trước khi follower kịp copy.
- Không key thì không có thứ tự theo tài khoản.

Sửa: `enable.idempotence=true`, `acks=all`, `max.in.flight ≤ 5`, key là `account_id`; consumer vẫn dedupe.
::::

### Bài 2: Đọc sự cố cộng điểm ba lần

Log: cùng `txn_ref=ORD-88` có 3 dòng `IPN received` cách nhau 30 s, mỗi dòng kèm `points +5000`. Handler trả HTTP 200 với body `{"status":"error","msg":"order already paid"}` cho lần 2 và 3. Chẩn đoán, sửa.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** handler cộng điểm **trước** khi kiểm trạng thái, và lần gửi lại nhận mã lỗi nên cổng tiếp tục gửi lại.
- **Sửa:** kiểm `order.isFinal()` và conditional update trước; cộng điểm cùng transaction với `markPaid`, chỉ khi `changed == 1`. Lần gửi lại trả đúng mã "đã xác nhận" theo spec của cổng. Thêm unique `(order_id)` trên bảng cộng điểm làm lớp chặn cuối.
::::

## Tóm tắt

- Mọi kênh là at-least-once; bên nhận tự khử trùng.
- Dedupe cùng transaction với nghiệp vụ, commit offset sau.
- Idempotent producer chỉ chống retry nội bộ của client; ghi rõ `enable.idempotence=true`, `acks=all`.
- IPN là nguồn sự thật; return URL chỉ để hiển thị.
- Lần IPN gửi lại trả "đã xác nhận", không trả lỗi.

Đọc thêm: [Phần 1: Khái niệm, API và database](/posts/idempotency-trong-he-thong-phan-tan).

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
