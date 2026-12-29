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
### Dual write vào database và Kafka
**Dual write** là một thao tác phải ghi vào hai nơi và cần cả hai cùng thành công. Database và Kafka không có transaction chung nên hai bên có thể lệch nhau.

- Ghi DB trước thì có thể mất event khi gửi lỗi
- Gửi event trước thì event đã đi dù ghi DB lỗi
- Bọc `send()` trong `@Transactional` thì commit lỗi, event vẫn đi

### Transactional outbox
Với **transactional outbox**, bạn ghi dữ liệu và event vào cùng database trong một transaction. Debezium đọc WAL rồi gửi event sang Kafka, có trễ thêm và có thể gửi trùng.

```mermaid
flowchart TD
  S["Service"] -->|"một transaction"| DB["Bảng balance + bảng outbox"]
  DB -->|"CDC đọc WAL"| K["Kafka topic"]
  K --> C["Consumer idempotent"]
```

### Phạm vi exactly-once của Kafka
**Exactly-once** của Kafka chỉ áp dụng khi đọc từ Kafka và ghi lại vào Kafka. Consumer ghi database hay gửi email có thể nhận trùng nên phải tự chống trùng.

| Luồng | Cách làm |
| --- | --- |
| Kafka → Kafka | Kafka transaction |
| Kafka → DB, email | At-least-once + idempotent |

### Cấu hình Kafka để không mất message
Producer mất message khi không retry, hoặc khi leader chết trước lúc follower chép xong. Consumer mất message khi commit offset trước khi xử lý.

- Producer đặt `acks=all`, bật idempotence và retry
- Topic có 3 bản sao, `min.insync.replicas=2`
- Consumer có `group.id` cố định và commit sau khi xử lý
- Unique constraint trong database chặn bản trùng

### Giữ thứ tự message bằng key
Kafka chỉ giữ thứ tự trong một partition. Thường chỉ cần đúng thứ tự theo từng đơn hàng, nên dùng mã đơn làm **key** để các event vào cùng partition.

```java
// key = orderId: mọi event của đơn vào một partition
kafkaTemplate.send("orders", order.id(), event);
// consumer: xử lý tuần tự trong partition,
// kiểm version để bỏ event cũ tới muộn
```

### Ghi nhớ
- Database và Kafka không có transaction chung.
- Cần ghi cả hai nơi thì dùng transactional outbox.
- Exactly-once chỉ áp dụng từ Kafka sang Kafka.
- Giữ thứ tự cần cùng key, producer idempotent và xử lý tuần tự.
### Điểm phỏng vấn
- Bọc `send()` trong transaction DB được không? → Không, vì Kafka không tham gia transaction của DB.
- Có exactly-once, sao vẫn phải chống trùng? → Vì lần ghi DB nằm ngoài transaction Kafka.
- Nhược điểm của outbox? → Event tới chậm hơn, có thể trùng, và bảng cần dọn.
### Lỗi thường gặp
- Tin "Kafka exactly-once" nghĩa là email, chuyển tiền chỉ xảy ra một lần.
- Commit offset trước khi xử lý xong, consumer chết thì mất message.
- Gửi event không có key mà vẫn cần đúng thứ tự theo đơn.
::::

Service thanh toán trừ 500.000 đồng trong database, xong gửi event `BillPaid` lên Kafka để service hoá đơn gạch nợ. Một pod bị kill đúng giữa hai bước. Khách mất tiền, hoá đơn vẫn báo chưa trả.

Cả đội họp lại và đổi thứ tự cho an toàn: gửi event trước, trừ tiền sau. Tuần sau pod khác chết cũng ở giữa hai bước, và lần này hoá đơn được gạch nợ trong khi tiền còn nguyên. Khi một thao tác phải ghi vào hai nơi (dual write), đặt lần ghi nào trước thì pod vẫn có thể chết ở giữa và làm hai bên lệch nhau.

Ý tiếp theo thường là cho cả hai vào một method `@Transactional`. Cách này vẫn không đủ. Annotation đó mở transaction của database, còn `send()` gửi record đi mà không đợi transaction commit. Nếu `COMMIT` lỗi thì database rollback, trong khi event đã nằm trong Kafka.

Gửi sau khi commit, bằng `@TransactionalEventListener(phase = AFTER_COMMIT)`, thì không còn event nào được gửi khi database rollback. Nhưng nếu commit xong mà pod chết trước khi kịp gửi thì event vẫn mất. Kafka có transaction của riêng nó, nhưng chỉ bao những gì ghi vào Kafka.

## Ghi event vào bảng outbox trong cùng transaction

Database bảo đảm được các lần ghi trong một transaction cùng thành công, nên hãy ghi event vào database luôn.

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

Debezium đọc WAL (write-ahead log), nơi PostgreSQL ghi mọi thay đổi trước khi áp dụng vào bảng. Khi thấy dòng mới trong `outbox`, Debezium gửi event đó sang Kafka. Event tới chậm hơn vài chục tới vài trăm mili giây. Vì nó đọc WAL chứ không đọc bảng, bạn có thể `INSERT` rồi `DELETE` dòng outbox ngay trong cùng transaction, event vẫn đi và bảng không phình ra.

Chưa có Debezium thì viết một job đọc bảng mỗi giây, gửi rồi đánh dấu. Dựng nhanh hơn, bù lại database phải trả lời thêm truy vấn, và chạy nhiều job song song thì thứ tự event có thể đảo. Mình bắt đầu bằng cách này khi hệ thống còn nhỏ.

Cả hai cách đều có lúc gửi một event hai lần, ví dụ khi tiến trình gửi chết trước lúc kịp ghi nhận. Vì vậy consumer phải tự chống trùng.

## Exactly-once của Kafka không bao gồm việc ghi database

"Kafka có exactly-once rồi, cần gì chống trùng" là câu rất hay gặp. Nó đúng với một luồng đọc từ topic này, tính toán, ghi sang topic khác. Kafka transaction gộp phần ghi ra và phần commit offset làm một, bên đọc đặt `read_committed` thì không thấy bản trùng.

Service hoá đơn thì ghi vào database. Nó gạch nợ xong rồi chết trước khi commit offset, lúc bật lại sẽ nhận đúng event đó lần nữa. Transaction của Kafka không bao gồm lần ghi vào database. Cách sửa là lưu id của event đã xử lý, trong cùng transaction với việc gạch nợ:

```java
// Consumer idempotent: cùng transaction với side effect
int fresh = jdbc.update("INSERT INTO processed_event (event_id) VALUES (?) ON CONFLICT DO NOTHING", e.id());
if (fresh == 1) bills.markPaid(e.billId());   // retry hay connector phát lại: bỏ qua
```

Commit offset sau khi transaction này xong. Commit trước thì đổi "có thể trùng" thành "có thể mất", tệ hơn nhiều. Email và lời gọi API ngoài không nằm trong transaction được, nên phải chọn một trong hai cách: chấp nhận thỉnh thoảng gửi hai lần, hoặc gửi kèm idempotency key nếu bên kia hỗ trợ.

## Giữ thứ tự message bằng key theo tài khoản

Kafka chỉ giữ thứ tự trong một partition. Thường như vậy là đủ, vì event của tài khoản A đứng trước hay sau của tài khoản B không quan trọng. Dùng mã tài khoản làm key thì mọi event của nó vào chung một partition. Đó là lý do bảng outbox có cột `key`.

Producer bật idempotence, mặc định từ Kafka 3.0, thì gửi lại không làm đảo thứ tự. Consumer xử lý tuần tự trong từng partition; nếu đẩy record sang thread pool thì các event của một tài khoản lại có thể chạy sai thứ tự.

## Bài tập

### Bài 1: Gọi send() trong method @Transactional

AI viết đoạn này kèm câu "Có transaction nên luôn khớp". Tìm chỗ sai, nghĩ ra một test chứng minh, rồi sửa.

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

### Bài 2: Tài khoản đã khoá vẫn hiện ACTIVE vì event sai thứ tự

Consumer báo tài khoản A đang `ACTIVE` dù event cuối cùng là `FROZEN`. Log producer cho thấy hai event gửi cách nhau 3 ms, key `null`, topic có 12 partition. Chuyện gì đã xảy ra, và bạn sửa thế nào?

::::deep[Lời giải Bài 2]
Không có key nên hai event có thể rơi vào hai partition. Consumer giữ partition có `ACTIVE` chạy chậm hơn, xử lý sau và ghi đè lên `FROZEN`.

Sửa bằng cách dùng `account_id` làm key và xử lý tuần tự trong partition. Để chắc hơn, mỗi event mang `version`, và câu update chỉ chạy khi version mới hơn (`UPDATE ... WHERE version < :v`), event cũ tới muộn thì bị bỏ qua.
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
