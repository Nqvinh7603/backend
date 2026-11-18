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

[Phần 1](/posts/idempotency-trong-he-thong-phan-tan) đã nói vì sao mọi kênh trong hệ thống phân tán là at-least-once, và cách khử trùng ở tầng API và database (unique constraint, conditional update, bảng idempotency key cùng transaction với nghiệp vụ). Phần này áp dụng cùng ý tưởng cho hai chỗ trùng lặp xảy ra thường xuyên nhất trên production: message Kafka được giao lại, và cổng thanh toán gọi lại callback. Cuối bài là bảng tổng hợp cho mọi tầng.

Nên đọc trước: [phần 1](/posts/idempotency-trong-he-thong-phan-tan), và [transaction và locking](/posts/transaction-isolation-locking) cho conditional update.

## 1. Consumer Kafka idempotent

Consumer at-least-once làm theo thứ tự: nhận message → xử lý → commit offset. Crash sau khi xử lý nhưng trước khi commit, hoặc rebalance giữa chừng, là message được giao lại. Producer cũng có thể gửi trùng (outbox publish lại, producer retry ở tầng ứng dụng). Nên consumer phải tự khử trùng:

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

Những chỗ cần nghĩ kỹ:

:::pitfall[Dedupe theo message_id không chặn được trùng do producer sinh message mới]{level=senior}
Khoá `(consumer_group, message_id)` chỉ chống việc **cùng một message** được giao lại (rebalance, crash trước khi commit offset). Nếu phía producer retry ở tầng ứng dụng (try/catch rồi gọi lại, outbox publish lại sau khi đã gửi được nhưng chưa kịp đánh dấu) và mỗi lần sinh một UUID mới cho `message_id`, consumer thấy hai message khác nhau và xử lý cả hai. Dùng khoá nghiệp vụ ổn định khi có (`transaction_id`, `order_id + event_type`), hoặc bắt producer sinh `message_id` một lần và lưu cùng bản ghi outbox để lần publish lại dùng đúng id cũ.
:::

:::tradeoff[Side effect ra ngoài DB trong consumer: chấp nhận trùng hay đưa qua DB]{level=senior}
Gửi email, push notification, gọi API đối tác không vào được transaction DB cùng bảng dedupe, nên crash ngay sau khi gửi mà trước khi commit vẫn gửi lại.
- **Chấp nhận at-least-once**: hợp với việc vô hại khi lặp (email "đơn đã giao" tới hai lần). Rẻ, không thêm hạ tầng.
- **Ghi "việc cần làm" vào DB** (cùng transaction với dedupe), một worker riêng thực hiện và đánh dấu xong; gọi bên ngoài kèm idempotency key của chính việc đó. Đúng cho việc có tiền hoặc không được lặp (gọi API hoàn tiền), đổi lại thêm bảng, worker và độ trễ.
- **Hỏi lại trước khi làm** (bên ngoài có API tra cứu): kiểm tra "đã gửi/đã hoàn chưa" trước mỗi lần gọi; tốn thêm một request và vẫn có khe hở nhỏ nếu không có idempotency key.
:::

- **Thứ tự**: message cũ tới sau message mới (retry, nhiều partition). Lưu `version` hoặc `event_time` trên bản ghi đích và chỉ cập nhật khi mới hơn: `UPDATE ... WHERE id = ? AND version < ?`.
- **Dọn dẹp**: giữ `processed_message` lâu hơn cửa sổ có thể giao lại (retention của topic + thời gian replay tối đa), rồi xoá theo lô hoặc partition theo ngày.

## 2. Idempotent producer của Kafka

Producer gửi batch, broker ghi xong nhưng ack bị mất, producer retry: không có gì ngăn thì broker ghi batch **hai lần**. `enable.idempotence=true` giải quyết đúng trường hợp này:

- Mỗi producer nhận một **Producer ID** (PID) và epoch; mỗi batch gửi tới một partition mang **sequence number** tăng dần.
- Broker nhớ sequence cuối của mỗi (PID, partition): batch có sequence đã thấy thì bỏ (trả ack thành công), batch nhảy cóc sequence thì báo lỗi thay vì ghi lệch thứ tự.
- Điều kiện: `acks=all`, `retries > 0`, `max.in.flight.requests.per.connection ≤ 5`.
- Từ Kafka 3.0, idempotence **bật mặc định** ở producer.

:::til[Con số 5 của max.in.flight đến từ việc broker chỉ nhớ 5 batch gần nhất]{level=senior}
Với mỗi (producer ID, partition), broker giữ metadata của **5 batch gần nhất** để nhận ra batch gửi lại. Vì vậy producer idempotent cho phép tối đa 5 request chưa có ack trên một connection: retry của bất kỳ batch nào trong số đó vẫn được broker nhận diện, và batch tới lệch sequence bị từ chối thay vì ghi sai thứ tự. Trước khi có idempotence (Kafka cũ), muốn giữ thứ tự khi retry phải đặt `max.in.flight=1`, trả giá bằng throughput.
:::

Phạm vi của nó hẹp hơn nhiều người nghĩ:

- Chỉ khử trùng trong một **phiên** producer: restart là có PID mới; muốn bền qua restart phải dùng `transactional.id`.
- Chỉ chống trùng do **retry nội bộ của client**. Ứng dụng tự gọi `send()` hai lần (vì try/catch, vì outbox publish lại) là hai message khác nhau với broker.
- Không nói gì về phía consumer.

:::pitfall[Đặt acks=1 là âm thầm tắt idempotent producer]{level=senior}
Vì idempotence mặc định bật từ Kafka 3.0, nhiều người nghĩ mình luôn có nó. Nhưng nếu cấu hình tường minh `acks=1` (hoặc `retries=0`, `max.in.flight > 5`) mà không đặt `enable.idempotence`, producer lặng lẽ tắt idempotence để chiều theo cấu hình xung đột. Ngược lại, đặt tường minh `enable.idempotence=true` cùng `acks=1` thì producer báo `ConfigException` khi khởi động. Cách an toàn: luôn ghi rõ `enable.idempotence=true` và `acks=all` trong cấu hình cho dữ liệu quan trọng, để xung đột lộ ra ngay thay vì âm thầm.
:::

Service ví mẫu của khoá học cấu hình đúng phần này (`acks=all`, `retries=30`, `enable.idempotence=true`, `max.in.flight=5`), nhưng có hai chỗ làm mất giá trị của nó: gửi message **không có key**, nên các giao dịch của cùng một tài khoản rơi vào nhiều partition và mất thứ tự; và bọc `kafkaTemplate.send()` trong try/catch, trong khi `send()` là bất đồng bộ, lỗi broker nằm trong `CompletableFuture` trả về chứ không ném ra. Dùng `debit_account` hoặc `transaction_id` làm key, và xử lý kết quả của future.

Chuyện "outbox publish lại" ở trên đến từ cách relay hoạt động: nó gửi message rồi mới đánh dấu bản ghi outbox là đã gửi, nên chết giữa hai bước là gửi lại. Mục "Transactional outbox" của bài [Case study: gọi fraud-check đồng bộ qua Kafka](/posts/kafka-request-reply-case-study) có schema outbox, câu relay dùng `FOR UPDATE SKIP LOCKED`, và trade-off giữa relay polling với CDC (Debezium đọc WAL hoặc binlog): CDC có độ trễ thấp hơn và không quét bảng, đổi lại thêm Kafka Connect phải vận hành; cả hai đều at-least-once.

## 3. Case study: IPN của cổng thanh toán

### 3.1. Luồng

Mục này chỉ tập trung vào phần idempotent của IPN. Toàn bộ luồng tích hợp (tạo URL thanh toán, ký và kiểm chữ ký HMAC, return URL, IPN, mã phản hồi cho cổng) có ở bài [Tích hợp cổng thanh toán kiểu VNPay](/posts/tich-hop-cong-thanh-toan-vnpay).

Với cổng thanh toán kiểu redirect (VNPay và tương tự): backend tạo đơn `PENDING_PAYMENT`, trả URL thanh toán đã ký cho frontend; người dùng thanh toán trên trang của cổng; sau đó có **hai đường** báo kết quả về:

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

- **IPN** (Instant Payment Notification): cổng gọi thẳng backend. Đây là **nguồn sự thật**. Cổng sẽ gửi lại nếu không nhận được phản hồi đúng định dạng.
- **Return URL**: trình duyệt quay về, chỉ để hiển thị. Người dùng sửa được tham số trên URL, hoặc đóng tab trước khi redirect, nên frontend phải hỏi backend trạng thái thật.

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

Các ý chính:

1. **Xác minh chữ ký và số tiền** trước khi tin bất kỳ tham số nào. So số tiền theo đơn vị nhỏ nhất (cổng kiểu VNPay gửi số tiền đã nhân 100).
2. **State machine**: chỉ chuyển từ `PENDING_PAYMENT`; trạng thái cuối (`PAID`, `FAILED`, `EXPIRED`) không bao giờ bị ghi đè. Conditional update làm trọng tài khi hai IPN tới cùng lúc.
3. **Mã phản hồi** đúng spec của cổng cho từng trường hợp (đã xác nhận, sai chữ ký, sai số tiền, không thấy đơn); cổng dựa vào đó để quyết định có gửi lại không. Trả "đã xác nhận" cho lần gửi lại, đừng trả lỗi, không thì cổng gửi mãi.
4. **Unique constraint trên mã giao dịch của cổng** trong bảng payment/ledger, lớp chặn cuối cùng nếu code có lỗi.
5. **IPN không bao giờ tới**: job đối soát định kỳ gọi API truy vấn giao dịch của cổng cho các đơn `PENDING_PAYMENT` quá N phút; quá hạn thanh toán thì chuyển `EXPIRED` và nhả các đêm/ghế đang giữ.

:::tradeoff[Tin IPN, tin return URL hay chủ động hỏi cổng]{level=senior}
- **Return URL**: tới nhanh nhất với người dùng nhưng đi qua trình duyệt, sửa được, có thể không bao giờ tới. Chỉ dùng để hiển thị.
- **IPN**: server-to-server, có chữ ký, được gửi lại; là nguồn sự thật chính. Có thể trễ, trùng, hoặc mất hẳn khi endpoint của bạn chết lâu.
- **Chủ động truy vấn** (query transaction API): chắc chắn nhất, dùng cho đối soát và khi IPN quá hạn. Tốn request và bị giới hạn tần suất, không dùng thay IPN cho mọi đơn.
Thiết kế đúng dùng cả ba: IPN cập nhật trạng thái, return URL kích hoạt frontend hỏi backend, job đối soát vá các đơn bị lỡ.
:::

## 4. Lưu gì, trả gì, giữ bao lâu

| Tầng | Khoá khử trùng | Lưu | Trả cho lần lặp | Giữ bao lâu |
| --- | --- | --- | --- | --- |
| API | `(client_id, Idempotency-Key)` | Hash body, trạng thái, status + body response | Response cũ; `422` nếu body khác; `409` nếu đang chạy | 24 giờ tới vài ngày |
| Tạo bản ghi | Khoá nghiệp vụ `(user_id, request_id)` | Chính bản ghi | Bản ghi đã có | Vĩnh viễn (là dữ liệu) |
| Chuyển trạng thái | Trạng thái hiện tại | Không cần | Kết quả hiện tại | Không áp dụng |
| Consumer | `(consumer_group, message_id)` hoặc id nghiệp vụ | Dấu "đã xử lý" | Bỏ qua, commit offset | > retention + cửa sổ replay |
| Producer Kafka | (PID, partition, sequence) | Broker tự giữ | Ack thành công | Trong phiên producer |
| IPN | Mã đơn + trạng thái cuối, unique mã giao dịch cổng | Giao dịch, bút toán | Mã "đã xác nhận" | Vĩnh viễn |

## Bài tập

### Bài 1: Review cấu hình producer

Đề: producer có `acks=1`, `retries=10`, `max.in.flight.requests.per.connection=10`, không đặt `enable.idempotence`, gửi message không key. Nêu rủi ro và sửa.

Lời giải: `acks=1` và `max.in.flight=10` làm idempotence bị tắt; retry khi ack mất tạo bản ghi trùng; in-flight > 1 không có idempotence cho phép retry ghi lệch thứ tự; `acks=1` mất dữ liệu nếu leader chết trước khi follower kịp copy. Không key thì không có thứ tự theo tài khoản. Sửa: `acks=all`, `enable.idempotence=true`, `max.in.flight=5`, key = `account_id`, topic `min.insync.replicas=2`, và consumer vẫn khử trùng theo id nghiệp vụ.

## Câu hỏi phỏng vấn

### Junior

:::interview[Vì sao không cập nhật trạng thái thanh toán theo return URL?]{level=junior}
Return URL đi qua trình duyệt: người dùng sửa được tham số, hoặc đóng tab trước khi redirect nên nó không bao giờ tới. Chỉ dùng nó để hiển thị và để frontend hỏi backend trạng thái thật. Trạng thái được cập nhật từ IPN server-to-server có chữ ký, cộng job đối soát.
:::

### Mid

:::interview[Thiết kế consumer Kafka idempotent thế nào?]{level=mid}
Trong cùng một transaction DB: insert (consumer_group, message_id hoặc id nghiệp vụ) vào bảng processed_message với ON CONFLICT DO NOTHING, nếu insert được thì mới ghi thay đổi nghiệp vụ; commit offset sau khi transaction commit. Message tới lại sẽ đụng khoá và bị bỏ qua. Xử lý thứ tự bằng version hoặc event_time, và dọn bảng dedupe sau khoảng retention cộng cửa sổ replay.
:::

:::interview[Bảng processed_message nên giữ bao lâu?]{level=mid}
Lâu hơn khoảng thời gian một message có thể được giao lại: retention của topic cộng cửa sổ replay tối đa bạn cho phép (reset offset khi sự cố). Ngắn hơn thế thì một lần replay sẽ xử lý lại message cũ. Dọn theo lô hoặc partition bảng theo ngày để xoá rẻ; nếu dedupe theo khoá nghiệp vụ nằm luôn trong bảng dữ liệu thì không cần dọn.
:::

### Senior

:::interview[Idempotent producer của Kafka hoạt động thế nào và giới hạn của nó?]{level=senior}
Producer có PID và epoch, mỗi batch tới một partition có sequence number; broker nhớ sequence gần nhất theo (PID, partition), bỏ batch trùng và từ chối batch lệch thứ tự. Cần acks=all, retries > 0, max.in.flight ≤ 5; mặc định bật từ Kafka 3.0 nhưng bị tắt âm thầm nếu đặt acks=1 mà không ghi rõ enable.idempotence. Giới hạn: chỉ trong một phiên producer (restart có PID mới, cần transactional.id), chỉ chống trùng do retry nội bộ của client, không chống việc ứng dụng gọi send hai lần, và không nói gì về consumer.
:::

:::interview[Thiết kế handler IPN cho cổng thanh toán thế nào?]{level=senior}
Xác minh chữ ký, tìm đơn, so số tiền, rồi mới xử lý. Đơn đã ở trạng thái cuối thì trả mã "đã xác nhận" để cổng ngừng gửi lại. Cập nhật bằng conditional update theo state machine (chỉ từ PENDING_PAYMENT), ghi giao dịch và ledger trong cùng transaction, unique constraint trên mã giao dịch của cổng. Return URL chỉ để hiển thị. Có job đối soát hỏi cổng cho các đơn pending quá hạn, chuyển EXPIRED và nhả tài nguyên đang giữ.
:::

:::interview[Kafka đã có exactly-once, sao consumer vẫn phải idempotent?]{level=senior}
Exactly-once của Kafka (idempotent producer, transaction, read_committed) chỉ bao luồng đọc từ Kafka, xử lý, ghi lại Kafka, nơi offset và output commit trong cùng một transaction Kafka. Ghi vào PostgreSQL, gọi API hay gửi email nằm ngoài transaction đó; crash giữa lúc ghi DB và commit offset vẫn làm message được xử lý lại. Nên side effect ra ngoài vẫn cần dedupe trong DB, cùng transaction với thay đổi nghiệp vụ.
:::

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

---

Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
