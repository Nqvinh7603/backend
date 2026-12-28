---
title: "Kafka trong thực tế (2): dual write, exactly-once và thứ tự message"
description: "Tiền đã trừ mà hoá đơn chưa gạch nợ, vì pod chết giữa lúc ghi database và gửi Kafka. Đổi thứ tự hay bọc @Transactional đều không cứu được. Cách ghi để hai bên khớp nhau, và exactly-once của Kafka thật ra lo tới đâu."
date: 2026-11-18
area: messaging
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [kafka, dual-write, transactional-outbox, exactly-once, message-ordering, debezium]
---

> Cụm bài **Kafka: bài toán và pattern**: [1. Số partition, message lớn, lag và tác vụ chạy lâu](/posts/kafka-so-partition-lag-va-tac-vu-dai) · **2. Dual write, exactly-once và thứ tự message**

:::summary
Không có transaction nào bao được cả database lẫn Kafka, nên ghi hai bên lần lượt thì sớm muộn cũng lệch. Hãy ghi event vào một bảng outbox trong cùng transaction với dữ liệu, rồi để Debezium đọc log của database và gửi sang Kafka. Event có thể tới hai lần, vì vậy consumer nào ghi database hay gửi email đều phải tự chống trùng, kể cả khi Kafka đã bật exactly-once.
:::

::::sheet
### Dual write là gì
**Dual write** là một thao tác phải ghi vào hai nơi và cần cả hai cùng thành công hoặc cùng không. Hai lần đều vào Kafka thì **Kafka transaction** lo được; DB cộng Kafka thì không có transaction chung.

- Ghi DB rồi gửi event: gửi lỗi, DB đã đổi
- Gửi event rồi ghi DB: DB lỗi, event đã đi
- `@Transactional` quanh `send()`: commit lỗi, event vẫn đi

### Transactional outbox
Ghi trạng thái và một dòng vào bảng **`outbox`** trong **cùng** transaction DB; **CDC** (Debezium đọc WAL) đẩy dòng đó ra Kafka. Giá phải trả: trễ và at-least-once.

```mermaid
flowchart TD
  S["Service"] -->|"một transaction"| DB["Bảng balance + bảng outbox"]
  DB -->|"CDC đọc WAL"| K["Kafka topic"]
  K --> C["Consumer idempotent"]
```

### Exactly-once nói cho đúng
Exactly-once của Kafka chỉ phủ luồng **Kafka → Kafka** (ghi Kafka và commit offset). Luồng có side effect như ghi DB, gửi email thì là **at-least-once + consumer idempotent**.

| Luồng | Cách làm |
| --- | --- |
| Kafka → Kafka | Kafka transaction |
| Kafka → DB, email | At-least-once + idempotent |

### Không mất message
At-least-once cần cả hai đầu. Producer mất khi không retry hoặc leader chết trước khi follower chép; consumer mất khi **commit trước khi xử lý**.

- Producer: `acks=all`, bật idempotence, retry
- Topic: RF 3, `min.insync.replicas=2`
- Consumer: commit sau khi xử lý, `group.id` cố định
- Chặn trùng: unique constraint hoặc ghi đè

### Thứ tự message
Kafka chỉ giữ thứ tự **trong một partition**. Phần lớn bài toán chỉ cần thứ tự theo từng đơn, từng người: cho cùng **key** để vào cùng partition.

```java
// key = orderId: mọi event của đơn vào một partition
kafkaTemplate.send("orders", order.id(), event);
// consumer: xử lý tuần tự trong partition,
// kiểm version để bỏ event cũ tới muộn
```

### Ghi nhớ
- Không có transaction chung cho DB và Kafka.
- DB + Kafka: dùng transactional outbox.
- Exactly-once chỉ phủ Kafka → Kafka.
- Thứ tự đầu-cuối: cùng key, idempotent producer, xử lý tuần tự.
### Điểm phỏng vấn
- Bọc `send()` trong transaction DB được không? → Không; Kafka không tham gia transaction DB.
- Có exactly-once, sao vẫn idempotent? → Ghi DB nằm ngoài transaction Kafka.
- Nhược điểm của outbox? → Trễ thêm, bảng phình, chỉ at-least-once.
### Lỗi thường gặp
- Tin "Kafka exactly-once" nghĩa là email, chuyển tiền chỉ xảy ra một lần.
- Commit offset trước khi xử lý xong, consumer chết là mất message.
- Gửi không có key rồi mong event một đơn đúng thứ tự.
::::

Service thanh toán trừ 500.000 đồng trong database, xong gửi event `BillPaid` lên Kafka để service hoá đơn gạch nợ. Một pod bị kill đúng giữa hai bước. Khách mất tiền, hoá đơn vẫn báo chưa trả.

Cả đội họp lại và đổi thứ tự cho an toàn: gửi event trước, trừ tiền sau. Tuần sau pod khác chết cũng ở giữa hai bước, và lần này hoá đơn được gạch nợ trong khi tiền còn nguyên. Hai lần ghi vào hai nơi (dual write) thì đặt cái nào trước cũng có một khe hở ở giữa.

Ý tiếp theo thường là cho cả hai vào một method `@Transactional`. Khe hở vẫn còn. Annotation đó mở transaction của database, còn `send()` gửi record đi ngay lúc được gọi, không đợi ai. Tới lúc `COMMIT` mà lỗi thì database quay lại như cũ, event thì đã nằm trong Kafka.

Gửi sau khi commit, bằng `@TransactionalEventListener(AFTER_COMMIT)`, sửa được chiều đó và mở lại chiều kia: commit xong, pod chết trước khi kịp gửi, event mất. Kafka có transaction của riêng nó, nhưng chỉ bao những gì ghi vào Kafka.

## Ghi event vào chính database đó

Nếu chỉ database mới bảo đảm được hai lần ghi cùng xong, thì cho event vào database luôn.

```sql
CREATE TABLE outbox (
  id         uuid PRIMARY KEY,
  topic      varchar(255) NOT NULL,
  key        bytea,          -- account_id: quyết định partition và thứ tự
  value      bytea NOT NULL, -- event đã serialize
  created_at timestamptz NOT NULL DEFAULT now()
);

BEGIN;
UPDATE balance SET amount = amount - 500000 WHERE account_id = 'A' AND amount >= 500000;
INSERT INTO outbox (id, topic, key, value) VALUES (gen_random_uuid(), 'bill-events', 'A', :payload);
COMMIT;   -- cả hai, hoặc không gì cả
```

Bảng này gọi là transactional outbox. Việc còn lại là chuyển nó sang Kafka.

```mermaid
flowchart TB
  H["Handler"] -->|"1. BEGIN: UPDATE balance + INSERT outbox, COMMIT"| DB[("PostgreSQL")]
  DB -->|"2. WAL stream"| CDC["Debezium"]
  CDC -->|"3. phát event"| T[("topic bill-events")]
```

Debezium đọc WAL, cuốn nhật ký mà PostgreSQL ghi mọi thay đổi trước khi áp dụng, thấy dòng mới trong `outbox` thì gửi đi. Event tới chậm hơn vài chục tới vài trăm mili giây. Vì nó đọc WAL chứ không đọc bảng, bạn có thể `INSERT` rồi `DELETE` dòng outbox ngay trong cùng transaction, event vẫn đi và bảng không phình ra.

Chưa có Debezium thì viết một job đọc bảng mỗi giây, gửi rồi đánh dấu. Dựng nhanh hơn, bù lại database phải trả lời thêm truy vấn, và chạy nhiều job song song thì thứ tự event có thể đảo. Mình bắt đầu bằng cách này khi hệ thống còn nhỏ.

Cả hai cách đều có lúc gửi một event hai lần, ví dụ khi tiến trình gửi chết trước lúc kịp ghi nhận. Bên nhận phải lo phần đó.

## Exactly-once dừng ở ranh giới của Kafka

"Kafka có exactly-once rồi, cần gì chống trùng" là câu rất hay gặp. Nó đúng với một luồng đọc từ topic này, tính toán, ghi sang topic khác. Kafka transaction gộp phần ghi ra và phần commit offset làm một, bên đọc đặt `read_committed` thì không thấy bản trùng.

Service hoá đơn thì ghi vào database. Nó gạch nợ xong rồi chết trước khi commit offset, lúc bật lại sẽ nhận đúng event đó lần nữa. Kafka không biết gì về lần ghi kia. Cách chữa là lưu id của event đã xử lý, trong cùng transaction với việc gạch nợ:

```java
// Consumer idempotent: cùng transaction với side effect
int fresh = jdbc.update("INSERT INTO processed_event (event_id) VALUES (?) ON CONFLICT DO NOTHING", e.id());
if (fresh == 1) bills.markPaid(e.billId());   // retry hay connector phát lại: bỏ qua
```

Commit offset sau khi transaction này xong. Commit trước thì đổi "có thể trùng" thành "có thể mất", tệ hơn nhiều. Email và lời gọi API ngoài không nằm trong transaction được, nên chọn trước: chấp nhận thỉnh thoảng gửi hai lần, hoặc gửi kèm idempotency key nếu bên kia hỗ trợ.

## Thứ tự theo từng tài khoản

Kafka chỉ giữ thứ tự trong một partition. May là ít khi cần hơn thế, vì event của tài khoản A đứng trước hay sau của tài khoản B không quan trọng. Dùng mã tài khoản làm key thì mọi event của nó vào chung một partition. Đó là lý do bảng outbox có cột `key`.

Producer bật idempotence, mặc định từ Kafka 3.0, thì gửi lại không làm đảo thứ tự. Consumer xử lý tuần tự trong từng partition; đẩy record sang thread pool là tự tay bỏ mất thứ tự vừa giữ được.

## Bài tập

### Bài 1: "Có transaction nên luôn khớp"

AI viết đoạn này kèm câu trên. Tìm chỗ sai, nghĩ ra một test chứng minh, rồi sửa.

```java
@Transactional
public void pay(Bill bill) {
    balances.debit(bill.accountId(), bill.amount());
    kafkaTemplate.send("bill-events", bill.accountId(), new BillPaid(bill.id()));
    bills.markPaid(bill.id());
}
```

::::deep[Lời giải Bài 1]
`send()` gửi event trong lúc transaction còn mở. `markPaid` ném lỗi, hoặc commit lỗi, thì database rollback mà `BillPaid` đã ở trong Kafka, và service khác gạch nợ một hoá đơn chưa trả. Chiều ngược lại, Kafka lỗi sau khi database đã commit thì mất event.

Test: chạy PostgreSQL và Kafka bằng Testcontainers, cho `markPaid` ném exception, rồi kiểm topic không có `BillPaid` nào. Test này đỏ với code trên.

Sửa: thay `send()` bằng `INSERT INTO outbox` trong cùng transaction với `debit` và `markPaid`. Consumer của `bill-events` chống trùng theo `bill.id()`.
::::

### Bài 2: Tài khoản bị khoá mà vẫn hiện ACTIVE

Consumer báo tài khoản A đang `ACTIVE` dù event cuối cùng là `FROZEN`. Log producer cho thấy hai event gửi cách nhau 3 ms, key `null`, topic có 12 partition. Chuyện gì đã xảy ra, và bạn sửa thế nào?

::::deep[Lời giải Bài 2]
Không có key nên hai event có thể rơi vào hai partition. Consumer giữ partition có `ACTIVE` chạy chậm hơn, xử lý sau và ghi đè lên `FROZEN`.

Sửa bằng cách dùng `account_id` làm key và xử lý tuần tự trong partition. Thêm một lớp phòng hờ: mỗi event mang `version`, và câu update chỉ chạy khi version mới hơn (`UPDATE ... WHERE version < :v`), event cũ tới muộn thì bị bỏ qua.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| dual write | /ˈdjuːəl raɪt/ | ghi hai nơi không có transaction chung | "Saving to the database and then publishing is a dual write." |
| transactional outbox | /trænˈzækʃənl ˈaʊtbɒks/ | bảng event ghi cùng transaction | "We write the event to an outbox table in the same transaction." |
| change data capture | /tʃeɪndʒ ˈdeɪtə ˈkæptʃə/ | bắt thay đổi từ log của DB | "Debezium does change data capture from the PostgreSQL WAL." |
| atomically | /əˈtɒmɪkli/ | nguyên tử, cùng thành hoặc cùng bại | "Both writes must happen atomically." |
| side effect | /saɪd ɪˈfekt/ | tác dụng ra bên ngoài | "Exactly-once in Kafka doesn't cover side effects like emails." |
| sink | /sɪŋk/ | đích ghi ra ngoài Kafka | "The sink flow writes to PostgreSQL, so the consumer must be idempotent." |
| fencing | /ˈfensɪŋ/ | chặn instance cũ (zombie) | "The transactional ID lets the broker fence zombie producers." |
| partial order | /ˈpɑːʃl ˈɔːdə/ | thứ tự từng phần | "We only need a partial order per account, not a global one." |
| total order | /ˈtəʊtl ˈɔːdə/ | thứ tự toàn phần | "Total order means one partition and no parallelism." |
| deduplicate | /diːˈdjuːplɪkeɪt/ | bỏ bản trùng | "We deduplicate with a unique constraint on the request ID." |
