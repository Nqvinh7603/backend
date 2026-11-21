---
title: "Distributed transaction: 2PC, TCC, saga, pivot transaction và transactional outbox"
description: "Vì sao transaction xuyên service không có strong consistency thật, thang mức nhất quán từ 2PC, AT, TCC, 2-phase message tới saga, orchestration vs choreography, pivot transaction, cách bù cho việc saga thiếu isolation, và hai hiểu lầm: distributed transaction tăng TPS, outbox giải quyết distributed transaction."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: system-design
tags: [distributed-transaction, saga, two-phase-commit, tcc, transactional-outbox]
---

> Cụm bài **Microservices trong system design**: [1. Ranh giới service](/posts/microservices-ranh-gioi-service) · **2. Distributed transaction: 2PC, saga, outbox** · [3. Case study: hệ thống liveness](/posts/thiet-ke-he-thong-liveness-heartbeat)

Đặt hàng cần trừ kho ở Inventory, trừ tiền ở Payment, tạo đơn ở Order: ba database, không có `BEGIN ... COMMIT` chung. Bài này so các cách giữ "tất cả hoặc không gì" xuyên service, chọn cái nào khi nào, và sửa hai hiểu lầm hay gặp. Transaction trong một database đã có ở [cụm bài transaction](/posts/transaction-ben-trong-mvcc-undo-log).

:::summary
- Mục tiêu chính của transaction là **atomicity**. Distributed transaction chạy đồng thời gần như luôn vi phạm **isolation**.
- 2PC cho nhất quán mạnh ở trường hợp suôn sẻ, nhưng giữ khoá suốt hai pha và kẹt khi coordinator chết.
- Thang nhất quán giảm dần: 2PC (XA) > AT > TCC > 2-phase message > saga. Đi xuống thì đồng thời và khả năng scale tăng.
- Saga: chuỗi transaction cục bộ, lỗi thì chạy bù (compensation). Cần idempotency và cách bù cho thiếu isolation (semantic lock, đọc lại, đổi thứ tự).
- Pivot transaction là bước "qua được là chắc chắn xong": trước nó phải bù được, sau nó phải retry tới khi thành công.
- Bẫy số 1: nghĩ outbox hay event sourcing "giải quyết distributed transaction". Outbox chỉ giải bài **dual write** (ghi DB và gửi message cùng nhau).

**Hình dung:** saga như đặt tour: đặt vé máy bay, khách sạn, xe; khách sạn hết phòng thì huỷ vé máy bay và xe đã đặt, chứ không có cách nào "đặt cả ba cùng một lúc".
:::

::::sheet
### ACID xuyên service còn gì
Trong một database, ACID có đủ. Xuyên service ta cố giữ **atomicity** (tất cả hoặc không gì); **isolation** gần như mất vì mỗi bước commit cục bộ ngay.

- Atomicity: mục tiêu chính của distributed transaction
- Consistency, durability: từng transaction cục bộ lo
- Isolation: saga khác thấy trạng thái dở dang
- ACID-C khác CAP-C (đọc thấy lần ghi mới nhất)

### Two-phase commit
**Coordinator** hỏi mọi bên "prepare được không", tất cả trả yes rồi mới bảo "commit". Nhất quán khi suôn sẻ, nhưng giữ khoá suốt hai pha.

```mermaid
sequenceDiagram
  participant TM as Coordinator
  participant A as Service A
  participant B as Service B
  TM->>A: prepare
  TM->>B: prepare
  A-->>TM: yes (giữ khoá)
  B-->>TM: yes (giữ khoá)
  TM->>B: commit
  TM->>A: commit
```

### Thang nhất quán
Càng xuống thang càng ít khoá toàn cục, đồng thời càng cao, nhưng ứng dụng tự làm nhiều hơn và chấp nhận **eventual consistency** lâu hơn.

| Mô hình | Cách làm | Hợp khi |
| --- | --- | --- |
| 2PC / XA | Prepare rồi commit | Ít bên, tải thấp |
| TCC | Try, Confirm, Cancel | Giữ chỗ tiền, kho, ghế |
| Saga | Transaction cục bộ + bù | Nhiều bước, nhiều service |

### Saga và pivot transaction
Saga là chuỗi transaction cục bộ, lỗi thì chạy **compensation** ngược lại. **Pivot** là bước "qua được là chắc chắn xong", ví dụ `authorizeCreditCard()`.

```mermaid
flowchart TD
  A["createOrder: bù được"] --> B["createTicket: bù được"]
  B --> C{"authorizeCreditCard: pivot"}
  C -->|lỗi| D["Bù ngược: rejectTicket, rejectOrder"]
  C -->|"thành công"| E["approveTicket, approveOrder"]
  E --> F["Retry tới khi xong"]
```

### Bù cho thiếu isolation
Saga khác đọc hoặc ghi đè trạng thái dở dang. Bù bằng **countermeasure** ở tầng thiết kế; orchestration hợp nhiều bước, choreography hợp 2–3 bước.

- Semantic lock: `APPROVAL_PENDING`, saga khác thất bại để retry
- Version: `UPDATE ... WHERE version = ?`
- Đổi thứ tự: bước tăng rủi ro đặt sau pivot
- Đọc lại trước khi ghi, đổi thì làm lại

### Outbox giải bài gì
**Transactional outbox** giải bài **dual write**: ghi DB và gửi message. Message vào bảng `outbox` cùng transaction, relay gửi sau; bên nhận phải idempotent.

```sql
BEGIN;
UPDATE account SET balance = balance - 30
 WHERE id = 'A';
INSERT INTO outbox (id, topic, payload)
VALUES (:msgId, 'transfer', :json);
COMMIT;
-- relay đọc outbox, gửi message queue
```

### Ghi nhớ
- Mục tiêu là đúng (atomicity), không phải tăng TPS.
- 2PC > AT > TCC > 2-phase message > saga.
- Trước pivot phải bù được, sau pivot phải retry được.
- Mọi bước và mọi compensation phải idempotent.
### Điểm phỏng vấn
- Nhược điểm 2PC? → Giữ khoá lâu, kẹt khi coordinator chết.
- Pivot transaction là gì? → Bước qua được thì saga chắc chắn chạy tới cuối.
- Outbox có phải distributed transaction? → Không, nó chỉ giải bài dual write.
### Lỗi thường gặp
- Coi compensation là rollback: nó là giao dịch nghiệp vụ mới, có thể thất bại.
- Đặt bước khó bù (gửi email) trước pivot.
- Nghĩ event sourcing hay outbox "giải quyết distributed transaction".
::::

::::lab
**Nhiệm vụ:** Thêm transactional outbox cho `POST /transfers` của MiniWallet (Phase 2): mỗi transfer đúng một event, hai relay song song không gửi trùng.

**Tự viết:** ghi outbox, `OutboxRelay`, test · **Được nhờ agent:** `V3__outbox_event.sql`, `EventPublisher` bản in-memory (Kafka ở Phase 3).

1. Tạo bảng `outbox_event(id, aggregate_id, event_type, payload, published_at)`, partial index trên `published_at IS NULL`.
2. Trong `TransferService.transfer`, `INSERT` dòng `TransferCompleted` cùng transaction.
3. Viết `OutboxRelay.relayBatch(size)` `@Transactional`: chọn dòng chưa gửi `FOR UPDATE SKIP LOCKED`, publish, đặt `published_at`.
4. Chạy 100 transfer, so số dòng `transfer` và `outbox_event`.
5. Hai thread cùng gọi `relayBatch(10)` đến khi hết: đếm event publish và số trùng.
6. Bỏ `FOR UPDATE SKIP LOCKED`, chạy lại bước 5.

### Kết quả phải thấy
```text
after 100 transfers : transfer rows = 100, outbox rows = 100, published = 0
2 relays, SKIP LOCKED    : relay A sent 50, relay B sent 50 | published = 100, distinct = 100, duplicates = 0, unpublished left = 0
BREAK 2 relays, no FOR UPDATE : relay A sent 100, relay B sent 80 | published = 180, distinct = 100, duplicates = 80, unpublished left = 0
```

### Thử phá
Tắt outbox, publish ngay trong `@Transactional` rồi ném exception trước commit: `transfer rows = 0`, A vẫn 1000.00, nhưng 1 event đã đi (event ma). Commit rồi mới publish, "crash" ở giữa: A còn 900.00, 0 event. Có outbox thì dòng vẫn chờ, relay chạy lại gửi đúng 1 event.

### Agent hỏi lại bạn
- Relay publish xong, crash trước commit: consumer phải làm gì?
- Chỉ `FOR UPDATE`, không `SKIP LOCKED`: có trùng không, mất gì?
- Hai relay có giữ thứ tự event của một tài khoản không?
::::

## 1. ACID xuyên service còn lại gì

**Ý chính:** trong một database, ACID có đủ. Xuyên service, ta cố giữ atomicity; consistency và durability do từng transaction cục bộ lo; isolation gần như mất.

- **Atomicity**: tất cả hoặc không gì. Đây là thứ distributed transaction cố đạt.
- **Consistency**: dữ liệu thoả mọi ràng buộc trước và sau. Mỗi transaction cục bộ giữ phần của nó. (Khác "consistency" trong CAP: mọi lần đọc thấy lần ghi mới nhất.)
- **Isolation**: transaction chạy đồng thời không thấy trạng thái dở dang của nhau. Distributed transaction chạy song song **sẽ** thấy, vì mỗi bước commit cục bộ ngay.
- **Durability**: commit rồi không mất. Từng database lo.

Hai loại: **nội bộ** (một database phân tán như TiDB tự lo transaction giữa các node) và **xuyên database, xuyên service**, chủ đề của bài này.

## 2. Two-phase commit và vì sao vẫn không "mạnh" thật

**Ý chính:** 2PC có một coordinator hỏi mọi bên "chuẩn bị được không" rồi mới bảo "commit". Đơn giản và nhất quán khi suôn sẻ, nhưng chậm, kẹt khi coordinator chết, và người đọc vẫn có thể thấy trạng thái lệch giữa hai lần commit.

```mermaid
sequenceDiagram
  participant TM as Coordinator
  participant A as Service A (RM)
  participant B as Service B (RM)
  TM->>A: ghi A - 30
  TM->>B: ghi B + 30
  TM->>A: prepare
  TM->>B: prepare
  A-->>TM: yes (giữ khoá)
  B-->>TM: yes (giữ khoá)
  TM->>B: commit
  TM->>A: commit
```

| Ưu | Nhược |
| --- | --- |
| Đơn giản với ứng dụng (JTA/XA lo) | Giữ khoá từ lúc ghi tới hết pha 2: chậm, tranh chấp cao |
| Nhất quán mạnh ở trường hợp suôn sẻ | Coordinator chết sau prepare: các bên giữ khoá, chờ (blocking) |
| | Ít nguồn hỗ trợ XA: Kafka, Redis, REST API của đối tác thì không |

Vì sao "mạnh" chỉ là trên lý thuyết: A = 60, B = 60, chuyển 30 từ A sang B. Coordinator gửi commit tới B trước; B commit, B = 90. Đúng lúc đó client đọc A và B: A vẫn là 60 (chưa nhận commit), B đã 90. Tổng 150, không phải 120. Pha 2 không xảy ra cùng một khoảnh khắc trên mọi bên. Chỉ database phân tán có đồng hồ/timestamp toàn cục (Spanner, TiDB) mới cho snapshot nhất quán qua các node.

## 3. Thang nhất quán: 2PC, AT, TCC, 2-phase message, saga

**Ý chính:** càng xuống thang, càng ít khoá toàn cục, đồng thời càng cao, nhưng ứng dụng phải tự làm nhiều hơn và chấp nhận thời gian không nhất quán dài hơn.

| Mô hình | Cách làm ngắn | Khi nào hợp |
| --- | --- | --- |
| 2PC / XA | Coordinator, prepare rồi commit, khoá suốt quá trình | Ít bên, cùng hỗ trợ XA, tải thấp |
| AT (Seata) | Mỗi bên commit cục bộ ngay, framework tự ghi undo log để rollback; giữ "global lock" trên dòng đã sửa | Muốn gần 2PC mà ít sửa code, các bên là DB quan hệ |
| TCC | Mỗi bên có 3 API: **Try** (giữ chỗ tài nguyên), **Confirm** (dùng chỗ đã giữ), **Cancel** (nhả) | Tài nguyên giữ chỗ được: tiền, tồn kho, ghế |
| 2-phase message (DTM) | Gửi "message chuẩn bị", commit transaction cục bộ, rồi xác nhận message; broker hỏi ngược nếu không nhận được xác nhận | Một bước cục bộ + các bước sau chắc chắn thành công |
| Saga | Chuỗi transaction cục bộ, lỗi thì chạy compensation ngược lại | Nhiều bước, nhiều service, chấp nhận eventual consistency |

::::deep[TCC chi tiết: ba bẫy kinh điển]
Ví dụ trừ tiền: `Try` chuyển 100 từ `available` sang `frozen`; `Confirm` trừ `frozen`; `Cancel` trả `frozen` về `available`. Ba bẫy:

- **Empty rollback**: `Try` chưa tới (mạng chậm) mà `Cancel` đã tới. `Cancel` phải nhận ra "chưa có Try" và không làm gì, nhưng ghi lại là đã cancel.
- **Suspension (treo)**: `Cancel` chạy xong, rồi `Try` đến muộn và giữ tiền mãi mãi. `Try` phải kiểm tra "đã cancel chưa" và từ chối.
- **Idempotency**: `Confirm`/`Cancel` có thể được gọi lại nhiều lần; phải ra cùng kết quả.

Cách chung: một bảng trạng thái `(global_tx_id, branch_id, state)` với unique, mọi API đọc/ghi bảng này trong cùng transaction cục bộ. DTM và Seata có sẵn "barrier" làm việc này.
::::

**Vì sao saga phổ biến trong microservices:** eventual consistency thường chấp nhận được (tạo đơn xong, người dùng không quan tâm kho cập nhật sau 1 giây; bước thanh toán trễ một chút cũng ổn), và saga không giữ khoá toàn cục nên chịu tải cao, scale tốt.

## 4. Saga: orchestration hay choreography

**Ý chính:** orchestration có một bộ điều phối ra lệnh từng bước; choreography để mỗi service nghe event và tự làm phần mình. Ít bước, ít nhánh thì choreography gọn; nhiều bước, nhiều nhánh thì orchestration dễ hiểu và dễ debug hơn.

Saga có lợi: không khoá toàn cục, không chặn, và phục hồi được từng phần (lỗi ở bước 4 thì bù bước 1–3). Cái giá: eventual consistency, phức tạp, mọi bước và mọi compensation phải idempotent.

| | Orchestration | Choreography |
| --- | --- | --- |
| Điều khiển | Order Processor gọi lần lượt Warehouse, Payment, Loyalty | Warehouse nghe `OrderPlaced`, phát `StockReserved`; Payment nghe `StockReserved`… |
| Ưu | Dễ debug: trạng thái saga ở một chỗ; luồng đọc được | Không có điểm trung tâm; mỗi đội chỉ xử lý luồng event vào |
| Nhược | Máy trạng thái khó bảo trì; logic dồn về orchestrator | Khó debug, không có trạng thái toàn cục; luồng ẩn trong subscription |

:::tradeoff[Chọn orchestration hay choreography]{level=senior}
Lập luận cho **choreography**: scale tốt hơn (không phụ thuộc khả năng scale của orchestrator), tách đội tốt hơn, ít lời gọi hơn, bền hơn vì event nằm trong broker có retention. Và nếu luồng phức tạp tới mức cần orchestrator thì có khi ranh giới service đã sai.

Lập luận cho **orchestration**: từ khoảng 4–5 bước, có nhánh, timeout, cần người duyệt, thì choreography thành "mạng nhện event" không ai nắm hết. Engine workflow (Temporal, Camunda) cho trạng thái bền, retry, timeout, và màn hình xem từng saga.

Cách mình chọn: 2–3 bước tuyến tính → choreography; nhiều bước, có nhánh hoặc tiền bạc cần audit → orchestration. Dù chọn gì, gắn `saga_id` vào mọi event và trace để debug được.
:::

## 5. Pivot transaction

**Ý chính:** chia các bước saga thành ba loại để biết bước nào phải viết compensation, bước nào phải retry tới khi xong.

Ví dụ saga tạo đơn đồ ăn:

| Bước | Service | Transaction | Compensation | Loại |
| --- | --- | --- | --- | --- |
| 1 | Order | `createOrder()` (PENDING) | `rejectOrder()` | Bù được |
| 2 | Consumer | `verifyConsumerDetails()` | — (chỉ đọc) | Bù được |
| 3 | Kitchen | `createTicket()` | `rejectTicket()` | Bù được |
| 4 | Accounting | `authorizeCreditCard()` | — | **Pivot** |
| 5 | Kitchen | `approveTicket()` | — | Retry tới khi xong |
| 6 | Order | `approveOrder()` | — | Retry tới khi xong |

- **Bù được** (compensatable): trước pivot, phải có cách hoàn tác.
- **Pivot**: bước quyết định đi hay dừng. Thành công thì saga **chắc chắn** chạy tới cuối.
- **Retry được** (retriable): sau pivot, không được thất bại vĩnh viễn; nếu lỗi thì retry (idempotent) tới khi thành công.

Mẹo thiết kế: đặt bước dễ thất bại nhất (thanh toán) làm pivot hoặc sớm, và các bước khó bù (gửi email, gọi đối tác không huỷ được) sau pivot.

## 6. Saga thiếu isolation: lost update và dirty read

**Ý chính:** vì mỗi bước commit ngay, saga khác có thể đọc hoặc ghi đè trạng thái dở dang. Bù bằng các "countermeasure" ở tầng thiết kế.

**Lost update**: saga "Tạo đơn" đang chạy thì saga "Huỷ đơn" bắt đầu và ghi đè trạng thái. Cách xử lý:

- **Semantic lock**: bước 1 của "Tạo đơn" đặt trạng thái `APPROVAL_PENDING`. Saga "Huỷ đơn" thấy trạng thái `*_PENDING` thì hoặc **chờ**, hoặc **thất bại ngay để client retry** (khuyên dùng: đơn giản, không giữ tài nguyên).
- **Version**: kiểm tra version/điều kiện trạng thái khi cập nhật (`UPDATE ... WHERE id = ? AND version = ?`), giống optimistic lock.
- **Cập nhật giao hoán** (commutative): thiết kế thao tác mà thứ tự không quan trọng, ví dụ cộng/trừ số dư thay vì ghi đè số dư.

**Dirty read**: một saga đọc dữ liệu đã commit cục bộ nhưng saga toàn cục chưa xong (có thể sẽ bị bù). Cách xử lý:

- **Đổi thứ tự**: đưa bước làm tăng rủi ro (cộng tiền, cộng điểm) ra sau pivot, bước giảm rủi ro (trừ, giữ chỗ) lên trước. Như vậy người đọc thấy trạng thái "thận trọng".
- **Đọc lại** (re-read): trước khi ghi, đọc lại xem dữ liệu còn như lúc đầu không, nếu đổi thì huỷ và bắt đầu lại.

:::pitfall[Compensation không phải "rollback"]{level=senior}
Compensation là một transaction mới về mặt nghiệp vụ, không xoá dấu vết: hoàn tiền là một giao dịch hoàn tiền, không phải xoá giao dịch trừ tiền. Nó có thể thất bại (thẻ đã đóng), có thể đến khi người dùng đã thấy trạng thái cũ, và phải idempotent. Thiết kế compensation cùng lúc với bước thuận, không để sau.
:::

## 7. Hai hiểu lầm

**Ý chính:** distributed transaction không làm hệ thống nhanh hơn, và outbox hay event sourcing không phải là distributed transaction.

**Hiểu lầm 1: dùng distributed transaction để tăng TPS.** Mục tiêu của nó là đúng (atomicity), không phải nhanh. Nó chỉ tăng TPS khi dữ liệu đã được chia (shard, tách service) **và** ít tranh chấp khoá: lúc đó nhiều node làm song song. Khi tranh chấp cao (mọi giao dịch chạm cùng tài khoản), thêm node chỉ thêm vòng mạng và thời gian giữ khoá.

**Hiểu lầm 2: outbox và event sourcing giải quyết distributed transaction.**

- **Event sourcing** là một cách lưu trữ: lưu chuỗi sự kiện thay vì trạng thái hiện tại, dựng lại trạng thái bằng cách phát lại, có "cỗ máy thời gian" xem trạng thái ở bất kỳ thời điểm nào. Nó không làm nhiều service commit cùng nhau.
- **Transactional outbox** giải bài **dual write**: ghi DB rồi gửi Kafka là hai hệ, crash ở giữa thì một bên có một bên không. Outbox ghi message vào bảng `outbox` **trong cùng transaction** với dữ liệu nghiệp vụ; một relay (polling hoặc CDC như Debezium) đọc bảng và đẩy lên broker, ít nhất một lần. Vì sao emit trước hay bọc transaction đều hỏng, và outbox với Debezium chạy thật: [dual write, exactly-once và thứ tự](/posts/kafka-dual-write-exactly-once-va-thu-tu).

```mermaid
flowchart LR
  subgraph Tx[Transaction cục bộ của Account A]
    W1[Bước 1: Trừ số dư A] --> W2[Bước 2: INSERT outbox]
    W2 --> W3[Bước 3: Commit]
  end
  W3 --> RL[Bước 4: Relay đọc outbox]
  RL --> MQ[[Message queue]]
  MQ --> CB[Bước 5: Service B nhận]
  CB --> CB2[Bước 6: Cộng số dư B, ghi processed_id, commit]
```

Kết hợp outbox (bên gửi) với consumer idempotent (bên nhận, khử trùng theo message id) ta được "local message table": một saga choreography hai bước đáng tin cậy. Chi tiết consumer idempotent ở [idempotency với Kafka](/posts/idempotency-kafka-va-ipn-thanh-toan).

::::deep[Outbox trong Spring Boot]
```java
@Transactional
public void withdraw(long accountId, long amount, UUID transferId) {
  accountRepo.debit(accountId, amount);                     // UPDATE ... WHERE balance >= ?
  outboxRepo.save(new OutboxEvent(transferId, "account",    // cùng transaction
      accountId, "MoneyWithdrawn", toJson(accountId, amount)));
}
```

- **Relay bằng polling**: `@Scheduled` mỗi 200 ms `SELECT ... FROM outbox WHERE sent_at IS NULL ORDER BY id LIMIT 500 FOR UPDATE SKIP LOCKED`, gửi Kafka (`acks=all`), đánh dấu `sent_at`. Đơn giản; trễ cỡ chu kỳ poll.
- **Relay bằng CDC**: Debezium đọc WAL/binlog, Outbox Event Router đẩy theo `aggregate_type`. Trễ thấp, không tải DB bằng polling, cần vận hành Kafka Connect.
- Key message = `aggregate_id` để giữ thứ tự theo tài khoản. Dọn bảng outbox định kỳ (partition theo ngày rồi drop).
- Bên nhận: bảng `processed_message(message_id PRIMARY KEY)` insert trong cùng transaction với việc cộng tiền; trùng thì bỏ qua.
::::

## Bài tập

### Bài 1: Saga đặt hàng thương mại điện tử

**Đề:** đặt hàng gồm: tạo đơn, giữ tồn kho, trừ tiền ví (hoặc thẻ), cộng điểm thưởng, tạo vận đơn với đối tác giao hàng (không huỷ được sau khi tạo). Thiết kế saga: thứ tự bước, pivot, compensation, choreography hay orchestration, xử lý khi user bấm huỷ giữa chừng.

::::deep[Lời giải Bài 1]
**Thứ tự và loại bước:**

1. Order: tạo đơn `PENDING` (semantic lock). Bù: `REJECTED`.
2. Inventory: giữ tồn kho (TCC-style: `reserved += qty`). Bù: nhả giữ chỗ.
3. Payment: trừ tiền. **Pivot**. Lỗi (không đủ tiền) → bù bước 2, 1.
4. Inventory: xác nhận trừ kho (`reserved → sold`). Retry tới khi xong.
5. Loyalty: cộng điểm. Đặt **sau** pivot vì là bước tăng giá trị (tránh dirty read: điểm cộng rồi bị thu lại). Retry.
6. Shipping: tạo vận đơn với đối tác. Không huỷ được nên phải sau pivot. Retry có idempotency key gửi đối tác.
7. Order: `CONFIRMED`.

**Điều phối**: 6–7 bước, có bước gọi đối tác chậm và cần theo dõi từng đơn → **orchestration** (một Order Saga lưu trạng thái trong DB hoặc Temporal). Giao tiếp giữa orchestrator và service qua Kafka command/reply, mỗi service dùng outbox + consumer idempotent.

**Huỷ giữa chừng**: đơn đang `PENDING` → API huỷ trả `409 Conflict, thử lại sau` (semantic lock, fail-fast). Đơn đã `CONFIRMED` → saga "Huỷ đơn" riêng: huỷ vận đơn nếu đối tác cho phép, hoàn tiền (giao dịch mới), trả kho, trừ điểm.

**Timeout**: mỗi bước có hạn chờ; quá hạn ở trước pivot thì bù, sau pivot thì cảnh báo và retry.
::::

## Ghi nhớ

- Giải thích được vì sao distributed transaction đồng thời vi phạm isolation, và ACID-C khác CAP-C.
- Vẽ được 2PC và chỉ ra vì sao client vẫn đọc được trạng thái lệch giữa hai lần commit.
- Xếp được 2PC, AT, TCC, 2-phase message, saga theo mức nhất quán và nói khi nào dùng mỗi cái.
- Phân loại được bước saga thành bù được, pivot, retry được.
- Kể được cách bù lost update và dirty read trong saga, và outbox giải bài gì.

## Câu hỏi phỏng vấn

### Mid

:::interview[2PC hoạt động thế nào và nhược điểm là gì?]{level=mid}
**Coordinator gửi prepare tới mọi bên, tất cả trả lời yes thì gửi commit, có bên no thì rollback; nhược điểm là giữ khoá suốt hai pha và bị kẹt khi coordinator chết sau prepare.**

Thêm: không phải hệ nào cũng hỗ trợ XA (Kafka, REST API của đối tác), và độ trễ tăng theo bên chậm nhất.
:::

:::interview[Transactional outbox giải quyết vấn đề gì?]{level=mid}
**Dual write: ghi DB và gửi message là hai hệ, crash ở giữa làm mất một bên. Outbox ghi message vào bảng trong cùng transaction với dữ liệu, rồi relay đẩy lên broker.**

Kết quả là at-least-once, nên bên nhận phải idempotent. Outbox không làm nhiều service commit cùng nhau.
:::

:::interview[Compensation trong saga khác rollback thế nào?]{level=mid}
**Rollback xoá như chưa từng xảy ra trong một database; compensation là một transaction nghiệp vụ mới đảo ngược hiệu ứng, ví dụ giao dịch hoàn tiền.**

Người khác có thể đã thấy trạng thái trước khi bù, compensation có thể thất bại và phải idempotent.
:::

### Senior

:::interview[Saga orchestration hay choreography? Bạn chọn thế nào?]{level=senior}
**Ít bước tuyến tính thì choreography (ít thành phần, đội độc lập); nhiều bước, có nhánh, timeout, cần audit thì orchestration với engine workflow.**

Choreography khó thấy luồng tổng thể và khó debug; orchestration dồn logic vào một chỗ và phụ thuộc khả năng scale của orchestrator. Luồng quá phức tạp có thể là dấu hiệu ranh giới service sai.
:::

:::interview[Pivot transaction là gì và ảnh hưởng thiết kế saga ra sao?]{level=senior}
**Là bước quyết định đi hay dừng: thành công thì saga phải chạy tới cuối. Trước nó mọi bước phải bù được, sau nó mọi bước phải retry được.**

Hệ quả: đặt bước dễ thất bại (thanh toán) làm pivot, đẩy bước không huỷ được (gọi đối tác, gửi email) và bước tăng giá trị (cộng điểm) ra sau pivot.
:::

:::interview[Saga thiếu isolation. Bạn chống lost update thế nào?]{level=senior}
**Semantic lock: bước đầu đặt trạng thái `*_PENDING`, saga khác thấy trạng thái này thì thất bại nhanh để client retry, hoặc chờ.**

Bổ sung: kiểm tra version khi cập nhật, thiết kế thao tác giao hoán (cộng/trừ thay vì ghi đè), và đổi thứ tự bước để giảm dirty read.
:::

:::interview[Đồng nghiệp đề xuất dùng distributed transaction để tăng TPS. Bạn phản hồi thế nào?]{level=senior}
**Distributed transaction để giữ đúng (atomicity), không để nhanh; nó chỉ tăng TPS khi dữ liệu đã được chia và ít tranh chấp khoá.**

Nếu các giao dịch tranh nhau cùng tài nguyên, thêm node chỉ thêm vòng mạng và thời gian giữ khoá. Hỏi lại nút thắt thật là gì (tranh chấp, I/O, CPU) rồi mới chọn shard, cache hay đổi thiết kế.
:::

:::interview[Khi nào bạn dùng TCC thay vì saga?]{level=senior}
**Khi tài nguyên giữ chỗ được (tiền, tồn kho, ghế) và không muốn người khác thấy trạng thái "đã trừ rồi hoàn": Try giữ chỗ, Confirm dùng, Cancel nhả.**

Đổi lại mỗi service phải viết ba API và xử lý empty rollback, suspension, idempotency. Saga dễ cài hơn khi bước không giữ chỗ được hoặc chấp nhận trạng thái trung gian hiện ra.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| two-phase commit | /tuː feɪz kəˈmɪt/ | commit hai pha | "Two-phase commit holds locks across both phases." |
| coordinator | /koʊˈɔːr.dən.eɪ.t̬ɚ/ | bộ điều phối | "If the coordinator dies after prepare, participants are stuck." |
| saga | /ˈsɑː.ɡə/ | chuỗi transaction cục bộ có bù | "We modeled checkout as a saga with four local transactions." |
| compensating transaction | /ˈkɑːm.pən.seɪ.t̬ɪŋ trænˈzæk.ʃən/ | transaction bù | "A refund is the compensating transaction for a charge." |
| pivot transaction | /ˈpɪv.ət trænˈzæk.ʃən/ | bước quyết định | "Payment is our pivot transaction, so later steps must be retriable." |
| orchestration | /ˌɔːr.kəˈstreɪ.ʃən/ | điều phối tập trung | "Orchestration keeps the saga state in one place." |
| choreography | /ˌkɔːr.iˈɑː.ɡrə.fi/ | tự phối hợp qua event | "With choreography, each service reacts to events." |
| semantic lock | /sɪˈmæn.t̬ɪk lɑːk/ | khoá bằng trạng thái nghiệp vụ | "APPROVAL_PENDING acts as a semantic lock on the order." |
| dual write | /ˈduː.əl raɪt/ | ghi hai hệ | "The outbox pattern removes the dual-write problem." |
| eventual consistency | /ɪˈven.tʃu.əl kənˈsɪs.tən.si/ | nhất quán sau cùng | "Users accept eventual consistency for loyalty points." |

---

Ghi chép dựa trên khoá System Design (Ronin Engineer), viết lại theo cách hiểu của mình.
