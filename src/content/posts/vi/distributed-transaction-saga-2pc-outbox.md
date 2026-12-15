---
title: "Distributed transaction: 2PC, TCC, saga, pivot transaction và transactional outbox"
description: "Vì sao transaction xuyên service không có strong consistency thật, thang mức nhất quán từ 2PC, AT, TCC, 2-phase message tới saga, orchestration vs choreography, pivot transaction, cách bù cho việc saga thiếu isolation, và hai hiểu lầm: distributed transaction tăng TPS, outbox giải quyết distributed transaction."
date: 2026-11-18
area: messaging
level: senior
access: pro_only
kind: concept
series: system-design
tags: [distributed-transaction, saga, two-phase-commit, tcc, transactional-outbox]
---

> Cụm bài **Microservices trong system design**: [1. Ranh giới service](/posts/microservices-ranh-gioi-service) · **2. Distributed transaction: 2PC, saga, outbox**

:::summary
```mermaid
flowchart LR
  subgraph Tx["Transaction cục bộ"]
    W1["Trừ số dư A"] --> W2["INSERT outbox"]
    W2 --> W3["Commit"]
  end
  W3 --> RL["Relay đọc outbox"]
  RL --> MQ[["Message queue"]]
  MQ --> CB["Service B: cộng số dư, ghi processed_id"]
```

- Mục tiêu chính của transaction là **atomicity**; distributed transaction chạy đồng thời gần như luôn mất **isolation**.
- 2PC cho nhất quán mạnh khi suôn sẻ, nhưng giữ khoá suốt hai pha và kẹt khi coordinator chết.
- Saga: chuỗi transaction cục bộ, lỗi thì chạy bù (compensation); cần idempotency và cách bù cho thiếu isolation.
- **Pivot** là bước "qua được là chắc chắn xong": trước nó phải bù được, sau nó phải retry tới khi thành công.
- Outbox không "giải quyết distributed transaction"; nó giải bài **dual write** (ghi DB và gửi message cùng nhau).

**Đọc tiếp nếu:** một thao tác của bạn chạm hai database hoặc một database và một broker.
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
Càng xuống thang càng ít global lock, đồng thời càng cao, nhưng ứng dụng tự làm nhiều hơn và chấp nhận **eventual consistency** lâu hơn.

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

## 1. Vấn đề

Đặt hàng cần trừ kho ở Inventory, trừ tiền ở Payment, tạo đơn ở Order: ba database, không có `BEGIN ... COMMIT` chung. Code đầu tiên lưu đơn rồi gọi `kafka.send`: broker lỗi 2 giây sau khi commit, 340 đơn đã lưu nhưng kho không bao giờ biết để giữ hàng.

## 2. Ý chính

Xuyên service ta chỉ cố giữ **atomicity** (tất cả hoặc không gì). Mỗi bước commit cục bộ ngay, nên saga khác thấy trạng thái dở dang: **isolation** mất. Càng ít khoá toàn cục thì càng scale, nhưng ứng dụng tự làm nhiều hơn.

| Mô hình | Cách làm | Dùng khi | Không dùng khi |
| --- | --- | --- | --- |
| 2PC / XA | coordinator, prepare rồi commit, khoá suốt quá trình | ít bên, cùng hỗ trợ XA, tải thấp | Kafka, Redis, API đối tác (không hỗ trợ XA) |
| TCC | **Try** giữ chỗ, **Confirm** dùng, **Cancel** nhả | tiền, tồn kho, ghế | tài nguyên không giữ chỗ được |
| Saga | chuỗi transaction cục bộ, lỗi thì bù ngược lại | nhiều bước, nhiều service, chấp nhận eventual consistency | cần nhất quán tức thì xuyên service |
| Outbox | message vào bảng `outbox` cùng transaction, relay đẩy lên broker | ghi DB và phát sự kiện | coi nó là cách commit nhiều service cùng nhau |

### 2.1 Thứ tự bước trong saga thế nào?

- **Pivot**: đặt bước dễ thất bại nhất (thanh toán) làm pivot hoặc sớm.
- Bước khó bù (gửi email, gọi đối tác không huỷ được) đặt **sau** pivot và retry tới khi xong.
- **Compensation không phải rollback**: hoàn tiền là một giao dịch mới, có thể thất bại, phải idempotent.
- Bù cho thiếu isolation: semantic lock (`APPROVAL_PENDING`), version khi update, đặt bước tăng giá trị (cộng điểm) sau pivot.
- 2–3 bước tuyến tính: **choreography** (mỗi service nghe event). Từ 4–5 bước, có nhánh, timeout, tiền cần audit: **orchestration** (Temporal, Camunda). Gắn `saga_id` vào mọi event.

## 3. Trong Java

```java
@Transactional
public Order place(PlaceOrder cmd) {
    Order order = orders.save(Order.pending(cmd));                      // semantic lock: PENDING
    outbox.save(new OutboxEvent(order.id(), "OrderPlaced", toJson(order)));  // cùng transaction
    return order;                                                       // không gọi kafka.send ở đây
}

@Scheduled(fixedDelay = 500)
@Transactional                                                           // khoá dòng giữ tới commit
void relay() {
    for (OutboxEvent e : outbox.findUnsent(100)) {                       // FOR UPDATE SKIP LOCKED
        kafka.send("orders", e.aggregateId(), e.payload()).join();       // ít nhất một lần
        outbox.markSent(e.id());
    }
}

@KafkaListener(topics = "orders")
@Transactional
void onOrderPlaced(OrderPlaced evt) {
    if (!processed.insertIfAbsent(evt.eventId())) return;                // consumer idempotent
    inventory.reserve(evt.items());
}
```

Relay có thể gửi trùng khi chết sau `send`, trước `markSent`, nên consumer phải idempotent. Debezium đọc WAL/binlog là cách thay cho relay tự viết. Ngôn ngữ khác: cùng mẫu cho Go, Node.js; Temporal có SDK cho Go, TypeScript, Java.

::::deep[2PC kẹt ở đâu, và ba bẫy của TCC]
- **2PC**: các bên trả "yes" ở pha prepare rồi giữ khoá chờ commit. Coordinator chết lúc này thì các bên chờ mãi (blocking). Pha 2 không xảy ra cùng lúc trên mọi bên, nên client vẫn có thể đọc lệch giữa hai lần commit.
- **TCC, bẫy 1: empty rollback**: Cancel đến khi Try chưa chạy (Try bị timeout trên đường). Cancel phải nhận ra và không làm gì.
- **TCC, bẫy 2: hanging**: Try đến **sau** Cancel; phải từ chối Try đó, không thì tài nguyên bị giữ mãi.
- **TCC, bẫy 3: idempotency**: Confirm và Cancel có thể bị gọi lại nhiều lần.
- Distributed transaction không làm hệ thống nhanh hơn: mục tiêu là đúng, chỉ tăng TPS khi dữ liệu đã chia **và** ít contention.
::::

## 4. Làm việc với AI

**Giao cho AI:** bảng các bước saga kèm compensation, cấu hình outbox với Debezium, test ca lỗi ở từng bước.

**Tự kiểm trong code AI viết:**

- [ ] Không có `save()` rồi `kafka.send()` trong cùng method mà không qua outbox.
- [ ] Mỗi bước trước pivot có compensation; mỗi bước sau pivot có retry.
- [ ] Mọi consumer và compensation idempotent (bảng `processed_event`).
- [ ] Bước gọi đối tác không huỷ được nằm sau pivot, gửi kèm idempotency key.
- [ ] Mọi event mang `saga_id` và trace id.

## 5. Bài tập

### Bài 1: Duyệt code đặt hàng AI viết

AI ghi "đã đảm bảo nhất quán vì có `@Transactional`". Liệt kê các cách dữ liệu lệch nhau và sửa.

```java
@Transactional
public Order place(PlaceOrder cmd) {
    Order order = orders.save(Order.create(cmd));
    kafka.send("orders", order.id(), toJson(order));
    paymentClient.charge(order.id(), order.total());   // HTTP
    return order;
}
```

::::deep[Lời giải Bài 1]
- `kafka.send` chạy **trước** commit: commit lỗi thì event đã đi, kho giữ hàng cho đơn không tồn tại. Commit xong mà broker lỗi thì ngược lại.
- `paymentClient.charge` trong transaction: thanh toán thành công rồi commit lỗi là đã trừ tiền mà không có đơn; HTTP chậm giữ connection và khoá.
- Sửa: lưu đơn `PENDING` và outbox trong một transaction; thanh toán là một bước saga (pivot) do orchestrator hoặc consumer chạy, gửi kèm idempotency key; kết quả quay về qua event để chuyển đơn sang `CONFIRMED` hoặc bù.
::::

### Bài 2: Thiết kế saga đặt hàng

Các bước: tạo đơn, giữ tồn kho, trừ tiền, cộng điểm thưởng, tạo vận đơn với đối tác giao hàng (không huỷ được). Sắp thứ tự, chỉ ra pivot và compensation, chọn choreography hay orchestration.

::::deep[Lời giải Bài 2]
| # | Bước | Bù | Loại |
| --- | --- | --- | --- |
| 1 | Order: đơn `PENDING` (semantic lock) | `REJECTED` | bù được |
| 2 | Inventory: `reserved += qty` | nhả giữ chỗ | bù được |
| 3 | Payment: trừ tiền | | **pivot** |
| 4 | Inventory: `reserved → sold` | | retry |
| 5 | Loyalty: cộng điểm (sau pivot để không phải thu lại) | | retry |
| 6 | Shipping: tạo vận đơn, kèm idempotency key | | retry |
| 7 | Order: `CONFIRMED` | | retry |

Bảy bước, có tiền và đối tác ngoài: chọn **orchestration**. User bấm huỷ trước pivot thì orchestrator chạy bù 2 rồi 1; sau pivot thì là luồng hoàn tiền riêng.
::::

## Tóm tắt

- Xuyên service chỉ giữ được atomicity; isolation mất.
- 2PC giữ khoá hai pha và kẹt khi coordinator chết.
- Saga: transaction cục bộ + compensation; pivot chia "bù được" và "retry tới khi xong".
- Compensation là giao dịch mới, phải idempotent.
- Outbox giải dual write, không giải distributed transaction.

Đọc thêm: [Ranh giới service](/posts/microservices-ranh-gioi-service).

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
