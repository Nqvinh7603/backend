---
title: "Idempotency phần 2: consumer Kafka, idempotent producer và IPN cổng thanh toán"
description: "Idempotency ở tầng messaging và thanh toán: consumer Kafka khử trùng bằng bảng processed_message, idempotent producer (PID, sequence, max.in.flight ≤ 5) và giới hạn của nó, handler IPN kiểu VNPay theo state machine, đối soát, và bảng tổng hợp lưu gì, giữ bao lâu ở từng tầng."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [idempotent-consumer, kafka-producer, payment-ipn, transactional-outbox, reconciliation]
---

> Cụm bài **Idempotency**: [1. Khái niệm, API và database](/posts/idempotency-trong-he-thong-phan-tan) · **2. Kafka và IPN cổng thanh toán**

[Phần 1](/posts/idempotency-trong-he-thong-phan-tan) đã giải thích vì sao mọi kênh là at-least-once, và cách khử trùng ở tầng API và database. Phần này áp dụng cùng ý tưởng cho hai chỗ trùng hay gặp nhất trên production: Kafka giao lại message, và cổng thanh toán gọi lại callback. Conditional update dùng ở đây có ở [transaction và locking](/posts/transaction-isolation-locking).

:::summary
- Consumer khử trùng bằng bảng `processed_message`: INSERT `ON CONFLICT DO NOTHING` **cùng transaction** với thay đổi nghiệp vụ, commit offset sau.
- Bẫy số 1: producer retry ở tầng ứng dụng mà sinh `message_id` mới thì dedupe theo id không chặn được. Dùng khoá nghiệp vụ ổn định.
- Idempotent producer (PID + sequence) chỉ chống trùng do retry nội bộ của client, trong một phiên. Cần `acks=all`, `max.in.flight ≤ 5`.
- Mặc định bật từ Kafka 3.0, nhưng đặt `acks=1` mà không ghi rõ `enable.idempotence` là bị tắt âm thầm.
- IPN là nguồn sự thật, return URL chỉ để hiển thị, job đối soát vá đơn bị lỡ.
- Handler IPN: chữ ký → số tiền → state machine (chỉ chuyển từ `PENDING_PAYMENT`). Lần gửi lại trả "đã xác nhận", không trả lỗi.
- Side effect ra ngoài DB (email, API): chấp nhận trùng, hoặc đi qua bảng việc cần làm.

**Hình dung:** bảng dedupe như sổ ký nhận: kiện đã ký thì shipper mang lại lần nữa cũng chỉ nghe "đã nhận rồi".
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
**`enable.idempotence`** cho broker nhận ra batch gửi lại khi ack bị mất, nhờ **PID và sequence number**. Chỉ chống trùng do retry nội bộ của client, trong một phiên.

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


## 1. Consumer Kafka idempotent

**Ý chính:** consumer at-least-once có thể nhận lại cùng message, nên ghi dấu "đã xử lý" vào DB trong cùng transaction với nghiệp vụ. Message tới lại sẽ đụng khoá chính và bị bỏ qua.

Thứ tự: nhận message → xử lý → commit offset (vị trí đã đọc tới trong partition). Message bị giao lại khi crash sau xử lý mà trước commit offset, khi rebalance (chia lại partition trong group) giữa chừng, hoặc khi producer gửi trùng (outbox publish lại, ứng dụng tự retry).

```sql
CREATE TABLE processed_message (
  consumer_group text        NOT NULL,
  message_id     uuid        NOT NULL,
  processed_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (consumer_group, message_id)
);
```

```java
@KafkaListener(topics = "wallet-transactions", groupId = "notification")
@Transactional   // transaction của DataSource: dedupe + nghiệp vụ commit cùng nhau
public void onFundTransfer(FundTransferEvent event) {
    int fresh = jdbc.update("""
        INSERT INTO processed_message (consumer_group, message_id) VALUES ('notification', ?)
        ON CONFLICT DO NOTHING""", event.messageId());
    if (fresh == 0) {
        log.info("duplicate {}, skip", event.messageId());
        return;                                   // vẫn để offset được commit bình thường
    }
    notificationRepository.save(Notification.from(event));
}
// Offset commit sau khi method trả về (AckMode.RECORD/BATCH). Crash trước đó: message tới lại,
// INSERT dedupe đụng khoá, bỏ qua. Không bao giờ ghi notification hai lần.
```

| Việc còn lại | Cách làm |
| --- | --- |
| **Thứ tự** (message cũ tới sau message mới) | Lưu `version` hoặc `event_time`, chỉ cập nhật khi mới hơn: `UPDATE ... WHERE id = ? AND version < ?` |
| **Dọn dẹp** | Giữ `processed_message` lâu hơn retention của topic + thời gian replay tối đa, xoá theo lô hoặc partition theo ngày |

:::pitfall[Dedupe theo message_id không chặn được trùng do producer sinh message mới]{level=senior}
Khoá `(consumer_group, message_id)` chỉ chống **cùng một message** giao lại. Producer retry ở tầng ứng dụng (try/catch, outbox publish lại khi chưa kịp đánh dấu) mà sinh UUID mới thì consumer thấy hai message khác nhau. Dùng khoá nghiệp vụ ổn định (`transaction_id`, `order_id + event_type`), hoặc sinh `message_id` một lần, lưu cùng bản ghi outbox.
:::

::::deep[Side effect ra ngoài DB: ba cách xử lý]
:::tradeoff[Side effect ra ngoài DB trong consumer: chấp nhận trùng hay đưa qua DB]{level=senior}
Gửi email, push notification, gọi API đối tác không vào được transaction DB cùng bảng dedupe. Crash ngay sau khi gửi mà trước khi commit thì vẫn gửi lại.
- **Chấp nhận at-least-once**: hợp với việc vô hại khi lặp (email "đơn đã giao" tới hai lần). Rẻ, không thêm hạ tầng.
- **Ghi "việc cần làm" vào DB** cùng transaction với dedupe; worker riêng thực hiện, đánh dấu xong, gọi bên ngoài kèm idempotency key của chính việc đó. Đúng cho việc có tiền hoặc không được lặp (gọi API hoàn tiền). Đổi lại: thêm bảng, worker và độ trễ.
- **Hỏi lại trước khi làm** (bên ngoài có API tra cứu): kiểm tra "đã gửi/đã hoàn chưa" trước mỗi lần gọi. Tốn thêm một request, vẫn có khe hở nhỏ nếu không có idempotency key.
:::
::::

## 2. Idempotent producer của Kafka

**Ý chính:** `enable.idempotence=true` cho broker nhận ra batch bị producer gửi lại khi ack bị mất, nhờ PID và sequence number. Nó chỉ chống trùng do retry nội bộ của client, không thay được dedupe ở consumer.

Vấn đề: broker ghi xong batch nhưng ack mất, producer retry, broker ghi **hai lần**. Mỗi producer có **Producer ID** (PID) và epoch (số thế hệ), mỗi batch tới một partition mang **sequence number** tăng dần. Broker nhớ sequence cuối của mỗi (PID, partition): batch đã thấy thì bỏ (vẫn ack thành công), batch nhảy cóc thì báo lỗi thay vì ghi lệch thứ tự.

Điều kiện: `acks=all`, `retries > 0`, `max.in.flight.requests.per.connection ≤ 5` (số request chưa có ack trên một connection); từ Kafka 3.0 **bật mặc định**.

| Giới hạn | Vì sao |
| --- | --- |
| Chỉ trong một **phiên** producer | Restart là PID mới; muốn bền qua restart dùng `transactional.id` |
| Chỉ chống **retry nội bộ của client** | Ứng dụng tự gọi `send()` hai lần là hai message khác nhau |
| Không nói gì về consumer | Consumer vẫn phải dedupe |

`transactional.id` chạy thế nào bên trong (coordinator, control marker, fencing) có ở [bài producer bên trong](/posts/kafka-producer-ben-trong).

:::pitfall[Đặt acks=1 là âm thầm tắt idempotent producer]{level=senior}
Đặt `acks=1` (hoặc `retries=0`, `max.in.flight > 5`) mà không đặt `enable.idempotence` thì producer lặng lẽ tắt nó; đặt rõ `enable.idempotence=true` cùng `acks=1` thì báo `ConfigException` khi khởi động. Luôn ghi rõ `enable.idempotence=true` và `acks=all` để xung đột lộ ra ngay.
:::

::::deep[Vì sao là 5, lỗi của service ví mẫu, và vì sao outbox publish lại]
:::til[Con số 5 của max.in.flight đến từ việc broker chỉ nhớ 5 batch gần nhất]{level=senior}
Với mỗi (producer ID, partition), broker giữ metadata của **5 batch gần nhất** để nhận ra batch gửi lại. Vì vậy producer idempotent cho phép tối đa 5 request chưa có ack trên một connection: retry của batch nào trong số đó cũng được nhận diện, batch lệch sequence bị từ chối thay vì ghi sai thứ tự. Trước khi có idempotence (Kafka cũ), muốn giữ thứ tự khi retry phải đặt `max.in.flight=1`, trả giá bằng throughput.
:::

**Một service ví mẫu** cấu hình đúng phần này (`acks=all`, `retries=30`, `enable.idempotence=true`, `max.in.flight=5`), nhưng hai chỗ làm mất giá trị của nó:

- Gửi message **không có key**, nên giao dịch của cùng một tài khoản rơi vào nhiều partition và mất thứ tự. Sửa: dùng `debit_account` hoặc `transaction_id` làm key.
- Bọc `kafkaTemplate.send()` trong try/catch. Nhưng `send()` là bất đồng bộ: lỗi broker nằm trong `CompletableFuture` trả về, không ném ra. Sửa: xử lý kết quả của future.

**Vì sao outbox publish lại:** relay (tiến trình đọc bảng outbox và đẩy lên Kafka) gửi message rồi mới đánh dấu bản ghi là đã gửi, nên chết giữa hai bước là gửi lại. Relay có thể polling (dùng `FOR UPDATE SKIP LOCKED`) hoặc CDC (Debezium đọc WAL hoặc binlog). CDC có độ trễ thấp hơn và không quét bảng, đổi lại thêm Kafka Connect phải vận hành. Cả hai đều at-least-once. Vì sao cần outbox ngay từ đầu (dual write) có ở [bài dual write và exactly-once](/posts/kafka-dual-write-exactly-once-va-thu-tu); outbox chỉ giữ một service nhất quán, nhiều service thì cần [saga](/posts/distributed-transaction-saga-2pc-outbox).
::::

## 3. Case study: IPN của cổng thanh toán

**Ý chính:** cổng báo kết quả qua hai đường, chỉ IPN có chữ ký mới được tin. Handler IPN kiểm chữ ký, số tiền, chỉ chuyển từ `PENDING_PAYMENT`, và trả "đã xác nhận" cho lần gửi lại.

### 3.1. Luồng

Với cổng kiểu redirect (VNPay và tương tự), backend tạo đơn `PENDING_PAYMENT` và trả URL đã ký; người dùng trả tiền trên trang của cổng, rồi kết quả về theo **hai đường**. Luồng tích hợp đầy đủ (tạo URL, ký HMAC, mã phản hồi) ở [Tích hợp cổng thanh toán kiểu VNPay](/posts/tich-hop-cong-thanh-toan-vnpay).

```mermaid
sequenceDiagram
    participant B as Trình duyệt
    participant FE as Frontend
    participant BE as Backend
    participant PG as Cổng thanh toán
    BE-->>FE: URL thanh toán đã ký
    FE->>PG: redirect, người dùng trả tiền
    PG->>BE: IPN server-to-server (có thể gửi lại nhiều lần)
    BE-->>PG: mã phản hồi đã nhận
    PG->>B: redirect về return URL
    B->>FE: return URL kèm tham số
    FE->>BE: hỏi trạng thái đơn
    BE-->>FE: trạng thái trong DB
```

| Đường | Vai trò |
| --- | --- |
| **IPN** (Instant Payment Notification) | Cổng gọi thẳng backend, **nguồn sự thật**; không nhận phản hồi đúng định dạng thì gửi lại |
| **Return URL** | Trình duyệt quay về, chỉ để hiển thị; tham số sửa được, tab có thể bị đóng, nên frontend hỏi backend trạng thái thật |

### 3.2. Handler IPN idempotent

```java
@GetMapping("/payment/ipn")
public IpnReply ipn(@RequestParam Map<String, String> params) {
    if (!signature.verify(params)) return IpnReply.INVALID_CHECKSUM;            // 1. chữ ký trước tiên
    Order order = orders.findByTxnRef(params.get("txn_ref")).orElse(null);
    if (order == null) return IpnReply.ORDER_NOT_FOUND;
    if (order.amountMinor() != Long.parseLong(params.get("amount"))) return IpnReply.INVALID_AMOUNT;
    if (order.isFinal()) return IpnReply.ALREADY_CONFIRMED;                   // 2. lần gửi lại: không làm gì

    boolean success = "00".equals(params.get("response_code"));
    int changed = tx.execute(s -> success
        ? orders.markPaid(order.id(), params.get("gateway_txn_no"))           // UPDATE ... WHERE status = 'PENDING_PAYMENT'
        : orders.markFailed(order.id(), params.get("response_code")));
    // changed == 0: IPN khác vừa xử lý xong đồng thời; vẫn trả "đã xác nhận"
    return changed == 1 ? IpnReply.CONFIRMED : IpnReply.ALREADY_CONFIRMED;
}
```

| # | Bước | Chi tiết |
| --- | --- | --- |
| 1 | **Chữ ký và số tiền** trước mọi tham số | So theo đơn vị nhỏ nhất (cổng kiểu VNPay gửi số tiền đã nhân 100) |
| 2 | **State machine** | Chỉ chuyển từ `PENDING_PAYMENT`; `PAID`, `FAILED`, `EXPIRED` không bị ghi đè; conditional update làm trọng tài khi hai IPN tới cùng lúc |
| 3 | **Mã phản hồi** đúng spec | Lần gửi lại nhận "đã xác nhận", không phải lỗi, không thì cổng gửi mãi |
| 4 | **Unique mã giao dịch của cổng** | Trong bảng payment/ledger: lớp chặn cuối |
| 5 | **IPN không tới** | Job đối soát gọi API truy vấn của cổng cho đơn `PENDING_PAYMENT` quá N phút; quá hạn thì `EXPIRED`, nhả đêm/ghế đang giữ |

:::tradeoff[Tin IPN, tin return URL hay chủ động hỏi cổng]{level=senior}
| Nguồn | Được | Mất |
| --- | --- | --- |
| **Return URL** | Nhanh nhất | Qua trình duyệt, sửa được, có thể không tới |
| **IPN** | Server-to-server, có chữ ký, được gửi lại | Có thể trễ, trùng, mất hẳn khi endpoint chết lâu |
| **Chủ động truy vấn** (query transaction API) | Chắc chắn nhất, cho đối soát | Tốn request, bị giới hạn tần suất |

Dùng cả ba: IPN cập nhật trạng thái, return URL kích hoạt frontend hỏi backend, job đối soát vá đơn bị lỡ.
:::

## 4. Lưu gì, trả gì, giữ bao lâu

**Ý chính:** tầng nào cũng cần một khoá khử trùng, nhưng thứ lưu và thời gian giữ khác nhau. Khoá tạm (Idempotency-Key, dấu consumer) giữ có hạn; khoá nằm trong dữ liệu thật (bản ghi, giao dịch) giữ vĩnh viễn.

::::deep[Bảng tổng hợp sáu tầng: khoá, thứ lưu, thứ trả, thời gian giữ]
| Tầng | Khoá khử trùng | Lưu | Trả cho lần lặp | Giữ bao lâu |
| --- | --- | --- | --- | --- |
| API | `(client_id, Idempotency-Key)` | Hash body, trạng thái, status + body response | Response cũ; `422` nếu body khác; `409` nếu đang chạy | 24 giờ tới vài ngày |
| Tạo bản ghi | Khoá nghiệp vụ `(user_id, request_id)` | Chính bản ghi | Bản ghi đã có | Vĩnh viễn (là dữ liệu) |
| Chuyển trạng thái | Trạng thái hiện tại | Không cần | Kết quả hiện tại | Không áp dụng |
| Consumer | `(consumer_group, message_id)` hoặc id nghiệp vụ | Dấu "đã xử lý" | Bỏ qua, commit offset | > retention + cửa sổ replay |
| Producer Kafka | (PID, partition, sequence) | Broker tự giữ | Ack thành công | Trong phiên producer |
| IPN | Mã đơn + trạng thái cuối, unique mã giao dịch cổng | Giao dịch, bút toán | Mã "đã xác nhận" | Vĩnh viễn |
::::

## Bài tập

### Bài 1: Review cấu hình producer

Đề: producer có `acks=1`, `retries=10`, `max.in.flight.requests.per.connection=10`, không đặt `enable.idempotence`, gửi message không key. Nêu rủi ro và sửa.

::::deep[Lời giải Bài 1]
Rủi ro:

- `acks=1` và `max.in.flight=10` làm idempotence bị tắt; retry khi ack mất tạo bản ghi trùng.
- In-flight > 1 mà không có idempotence thì retry có thể ghi lệch thứ tự.
- `acks=1` mất dữ liệu nếu leader chết trước khi follower kịp copy.
- Không key thì không có thứ tự theo tài khoản.

Sửa: `acks=all`, `enable.idempotence=true`, `max.in.flight=5`, key = `account_id`, topic `min.insync.replicas=2`, và consumer vẫn khử trùng theo id nghiệp vụ.
::::

## Ghi nhớ

- [ ] Dedupe cùng transaction với nghiệp vụ, commit offset sau.
- [ ] Dedupe theo `message_id` thua khi producer sinh id mới; dùng khoá nghiệp vụ.
- [ ] Idempotent producer: PID + sequence, `acks=all`, `max.in.flight ≤ 5`, chỉ trong một phiên.
- [ ] `acks=1` không ghi rõ `enable.idempotence` là tắt âm thầm.
- [ ] IPN là nguồn sự thật, return URL chỉ để hiển thị, job đối soát vá đơn lỡ.
- [ ] Handler IPN: chữ ký → số tiền → chỉ chuyển từ `PENDING_PAYMENT`, lần gửi lại trả "đã xác nhận".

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
