---
title: "Kafka trong thực tế (2): dual write, exactly-once và thứ tự message"
description: "Dual write giữa database và Kafka (vì sao emit trước hay bọc transaction đều hỏng, transactional outbox với Debezium), exactly-once cho luồng Kafka sang Kafka và luồng ghi ra database, và giữ thứ tự message từ producer tới consumer."
date: 2026-11-18
area: system-design
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [kafka, dual-write, transactional-outbox, exactly-once, message-ordering, debezium]
---

> Cụm bài **Kafka: bài toán và pattern**: [1. Số partition, message lớn, lag và tác vụ chạy lâu](/posts/kafka-so-partition-lag-va-tac-vu-dai) · **2. Dual write, exactly-once và thứ tự message**

:::summary
```mermaid
flowchart TB
  H["Handler"] -->|"1. BEGIN: UPDATE balance + INSERT outbox, COMMIT"| DB[("PostgreSQL")]
  DB -->|"2. WAL stream"| CDC["Debezium"]
  CDC -->|"3. phát event"| T[("topic bill-events")]
```

- Không transaction nào bao cả DB lẫn Kafka; ghi DB rồi gửi event sẽ có lúc lệch.
- Hai lần ghi vào Kafka: **Kafka transaction**. DB + Kafka: **transactional outbox** với CDC.
- Exactly-once của Kafka chỉ phủ Kafka → Kafka; có side effect thì at-least-once + consumer idempotent.
- At-least-once: producer `acks=all` + retry + idempotence; consumer commit **sau** khi xử lý.
- Kafka chỉ giữ thứ tự **trong partition**: cùng key + idempotent producer + xử lý tuần tự.

**Đọc tiếp nếu:** service của bạn vừa ghi DB vừa gửi event, hoặc ai đó nói "Kafka có exactly-once nên không cần chống trùng".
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

## 1. Vấn đề

Service thanh toán trừ số dư trong DB rồi gửi `BillPaid` lên Kafka. Pod bị kill giữa hai bước: **tiền đã trừ, hoá đơn không được gạch nợ**. Đội đổi thứ tự cho "an toàn", và tuần sau gặp chiều ngược lại: hoá đơn được gạch nợ mà tiền chưa trừ.

## 2. Ý chính

**Dual write** là một quy trình ghi hai nơi, cần cùng thành hoặc cùng bại. Hai nơi cùng là Kafka thì có Kafka transaction; DB + Kafka thì không có transaction chung.

| Cách | Hỏng khi |
| --- | --- |
| Lưu DB rồi gửi | chết giữa hai bước: trạng thái đổi, event mất |
| Gửi rồi lưu DB | chết giữa hai bước: event đã đi, trạng thái không đổi |
| `send()` trong `@Transactional` | gửi xong mà `COMMIT` lỗi: DB rollback, event đã đi |
| `@TransactionalEventListener(AFTER_COMMIT)` | chết sau commit, trước khi gửi: mất event |
| Transactional outbox | không lệch; giá là trễ vài chục tới vài trăm ms và at-least-once |

**Outbox**: ghi trạng thái và một dòng `outbox` trong **cùng** transaction DB; Debezium đọc WAL và phát event. Event là hợp đồng nghiệp vụ do bạn đặt tên, không lộ cấu trúc bảng như CDC trực tiếp.

### 2.1 Exactly-once tới đâu?

| Luồng | Ví dụ | Cách đạt |
| --- | --- | --- |
| Kafka → Kafka | topic A → stage → topic B | Kafka transaction: ghi output và commit offset input cùng transaction; đọc `read_committed` |
| Kafka → DB, email, API | topic B → stage → DB | **at-least-once + consumer idempotent** |

`enable.idempotence` chặn trùng trong log Kafka; Kafka transaction chặn trùng giữa các topic. Consumer chết sau khi ghi DB, trước commit offset, sẽ nhận lại record đó.

Thứ tự chỉ có **trong một partition**. Muốn event của một tài khoản theo đúng thứ tự: cùng key (`account_id`), idempotent producer (retry không đảo thứ tự), consumer xử lý tuần tự từng partition.

## 3. Trong SQL và Java

Bảng outbox lưu sẵn bytes đã mã hoá; consumer chặn trùng bằng unique constraint.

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

```java
// Consumer idempotent: cùng transaction với side effect
int fresh = jdbc.update("INSERT INTO processed_event (event_id) VALUES (?) ON CONFLICT DO NOTHING", e.id());
if (fresh == 1) bills.markPaid(e.billId());   // retry hay connector phát lại: bỏ qua
```

Producer: `acks=all`, `min.insync.replicas=2` với RF 3, idempotence (mặc định từ 3.0). Consumer: tắt auto-commit nếu xử lý không đồng bộ trong vòng poll.

::::deep[Vận hành outbox và Kafka transaction]
- **Thứ tự**: Debezium đọc WAL theo thứ tự commit và dùng cột `key` làm key Kafka. Hai transaction song song cho cùng tài khoản thì thứ tự là thứ tự commit; khoá dòng tài khoản nếu thứ tự nghiệp vụ quan trọng.
- **Dọn bảng**: Debezium đọc WAL chứ không đọc bảng, nên có thể `INSERT` rồi `DELETE` trong cùng transaction: WAL vẫn có lệnh insert, bảng luôn gần rỗng. Hoặc xoá theo lô dòng cũ hơn N giờ.
- **Polling relay** (không có CDC): `SELECT ... WHERE published_at IS NULL ORDER BY id LIMIT 500 FOR UPDATE SKIP LOCKED`, gửi Kafka, đánh dấu `published_at`. Dễ dựng hơn; tải DB cao hơn, nhiều relay song song có thể đảo thứ tự.
- **Kafka transaction**: `transactional.id` cố định mỗi instance, `initTransactions()` rồi `beginTransaction()`, `send()`, `sendOffsetsToTransaction()`, `commitTransaction()`. Instance cũ cùng `transactional.id` bị fence.
- Nhiều service cùng đổi dữ liệu thì cần saga, không chỉ outbox.
::::

## 4. Làm việc với AI

**Giao cho AI:** migration bảng outbox, cấu hình Debezium Outbox Event Router, test giết service giữa hai bước ghi.

**Tự kiểm trong code AI viết:**

- [ ] Không có `kafkaTemplate.send()` trong `@Transactional` như cách giữ nhất quán.
- [ ] Ghi trạng thái và dòng outbox trong cùng transaction.
- [ ] Consumer có side effect chặn trùng bằng unique constraint, cùng transaction.
- [ ] Key Kafka là id nghiệp vụ cần thứ tự (`account_id`).
- [ ] Producer `acks=all`, idempotence bật; consumer commit sau khi xử lý xong.

## 5. Bài tập

### Bài 1: Duyệt "nhất quán bằng @Transactional"

AI viết, mô tả "có transaction nên DB và Kafka luôn khớp". Tìm lỗi, nêu test chứng minh, sửa.

```java
@Transactional
public void pay(Bill bill) {
    balances.debit(bill.accountId(), bill.amount());
    kafkaTemplate.send("bill-events", bill.accountId(), new BillPaid(bill.id()));
    bills.markPaid(bill.id());
}
```

::::deep[Lời giải Bài 1]
`send()` gửi event **trong lúc** transaction còn mở. `markPaid` ném lỗi (hay commit lỗi) thì DB rollback, nhưng `BillPaid` đã nằm trong Kafka: service khác gạch nợ một hoá đơn chưa trả. Ngược lại, Kafka lỗi sau khi DB commit thì mất event.

Test: Testcontainers PostgreSQL + Kafka, cho `markPaid` ném exception, assert topic **không** có `BillPaid`: đỏ.

Sửa: transactional outbox. Ghi `INSERT INTO outbox` cùng transaction với `debit` và `markPaid`, Debezium phát event; consumer của `bill-events` idempotent theo `bill.id()`.
::::

### Bài 2: Đọc sự cố event đảo thứ tự

Consumer báo trạng thái tài khoản A ra `ACTIVE` dù event cuối là `FROZEN`. Log producer: hai event gửi cách nhau 3 ms, key `null`. Topic 12 partition. Chẩn đoán, sửa.

::::deep[Lời giải Bài 2]
**Chẩn đoán:** key `null` nên hai event rơi vào hai partition khác nhau (sticky partitioner chọn theo batch). Kafka chỉ giữ thứ tự trong một partition; consumer của partition chứa `ACTIVE` chạy chậm hơn và ghi đè sau.

**Sửa:** key là `account_id` để mọi event của A vào cùng partition; idempotent producer để retry không đảo thứ tự; consumer xử lý tuần tự trong partition. Thêm lưới an toàn: lưu `version` của event và chỉ cập nhật khi mới hơn (`UPDATE ... WHERE version < :v`).
::::

## Tóm tắt

- DB + Kafka không có transaction chung; dùng transactional outbox.
- `send()` trong `@Transactional` không làm hai lần ghi nguyên tử.
- Exactly-once của Kafka chỉ phủ Kafka → Kafka; sink cần consumer idempotent.
- Không mất: `acks=all`, retry, idempotence; commit sau khi xử lý.
- Thứ tự chỉ có trong partition: cùng key, xử lý tuần tự.

Đọc thêm: [Phần 1: Số partition, message lớn, lag và tác vụ chạy lâu](/posts/kafka-so-partition-lag-va-tac-vu-dai).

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
