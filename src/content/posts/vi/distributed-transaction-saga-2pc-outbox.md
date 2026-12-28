---
title: "Distributed transaction: 2PC, TCC, saga, pivot transaction và transactional outbox"
description: "Một đơn hàng chạm ba database, và không có COMMIT nào chung cho cả ba. Đi qua 2PC, TCC rồi tới saga để thấy mỗi cách bắt mình trả giá gì, nên xếp bước nào trước bước nào, và outbox giải quyết phần nào của câu chuyện."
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
Khi một thao tác chạm nhiều service, bạn không còn rollback chung nữa. Cách thường dùng là saga: mỗi service tự commit phần của mình, bước nào lỗi thì chạy bước bù cho những bước trước. Đặt việc dễ thất bại lên sớm, việc không rút lại được để sau cùng. Outbox chỉ lo cho việc lưu dữ liệu và gửi message đi cùng nhau, nó là một mảnh của saga.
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

Đặt một đơn hàng cần ba việc: Order tạo đơn, Inventory trừ kho, Payment trừ tiền. Hồi còn một database thì ba câu lệnh nằm trong một transaction. Tách ra ba service rồi thì mỗi nơi một database.

Bản đầu tiên lưu đơn xong gọi `kafka.send` để báo cho Inventory. Một hôm broker trục trặc ngay sau lúc commit, và 340 đơn nằm trong database mà kho không biết để giữ hàng. Khách đặt được, trả tiền được, tới lúc đóng gói mới biết hết hàng.

## Bắt cả ba cùng commit

Ý nghĩ đầu tiên là dựng lại cái transaction chung. Two-phase commit (2PC) làm đúng việc đó. Một coordinator hỏi từng bên "chuẩn bị xong chưa", bên nào cũng trả lời rồi thì ra lệnh commit.

Vướng ở quãng giữa. Đã trả lời "xong" thì phải giữ khoá mà chờ lệnh, và coordinator chết đúng lúc này thì khoá cứ nằm đó. Càng nhiều bên, càng nhiều khoá chờ nhau. Kafka, Redis và API của ngân hàng cũng không tham gia được vào kiểu này. Mình chỉ nghĩ tới 2PC khi có hai ba database cùng hỗ trợ XA và tải thấp.

## Giữ chỗ trước, trừ sau

Có những thứ giữ chỗ được, như tiền trong ví, ghế trên máy bay, hàng trong kho. Với chúng có TCC: Try giữ chỗ, mọi bên giữ được thì Confirm, có bên không được thì Cancel để nhả ra. Khoá nằm ở một cột nghiệp vụ như `reserved`, không giữ transaction của database.

Cái giá là mỗi service phải viết ba hàm thay cho một, và phải tính tới message đi lạc. Cancel có thể tới khi Try chưa từng chạy, lúc đó nó không được trả lại thứ chưa giữ. Try cũng có thể tới sau Cancel, và phải bị từ chối, nếu không chỗ đó bị giữ mãi.

## Đi từng bước, biết đường lùi

Phần lớn luồng đặt hàng dùng saga. Mỗi service commit ngay phần của mình rồi báo cho bước kế. Bước nào lỗi thì chạy các bước bù theo chiều ngược lại: nhả hàng, huỷ đơn.

Bước bù là một giao dịch mới. Hoàn tiền không xoá đi lần trừ tiền, sao kê của khách có hai dòng, và lần hoàn cũng có thể lỗi rồi phải thử lại. Vì vậy thứ tự các bước quan trọng hơn code của từng bước. Trong chuỗi có một điểm mà qua được là phải đi tới cùng, gọi là pivot. Với đơn hàng, đó thường là trừ tiền. Trước nó chỉ đặt những việc nhả ra được. Sau nó đặt những việc chắc chắn làm được nếu thử đủ lần, và cả những việc không rút lại được, như gửi email hay tạo vận đơn.

Các bước commit riêng nên người khác nhìn thấy đơn lúc còn dở. Đặt trạng thái `PENDING` cho đơn ngay từ bước đầu, và luồng nào muốn sửa đơn thì phải đợi nó ra khỏi trạng thái đó. Cộng điểm thưởng thì để sau pivot, vì điểm đã tiêu rồi thì khó đòi lại.

Ai ra lệnh cho bước tiếp theo? Hai ba bước thẳng hàng thì để mỗi service nghe event rồi tự làm, gọi là choreography. Nhiều hơn, hoặc có rẽ nhánh, có timeout, thì nên có một nơi giữ trạng thái và điều phối (orchestration), tự viết hoặc dùng Temporal, Camunda. Lúc 2 giờ sáng đi tìm một đơn đang kẹt ở đâu, bạn sẽ muốn có nơi đó để hỏi.

## Lưu đơn và gửi event cùng lúc

Còn 340 đơn ban đầu. Lưu vào database rồi gửi sang broker là ghi hai nơi, và saga nào chạy bằng message cũng vấp chỗ này ở từng bước. Transactional outbox chữa nó bằng cách ghi event vào một bảng trong cùng transaction với đơn.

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

`relay` có thể chết sau khi gửi mà chưa kịp đánh dấu, lần sau nó gửi lại. Vì vậy consumer phải kiểm `eventId` đã xử lý chưa. Bước bù cũng thế, gọi hai lần thì kết quả vẫn phải như một lần.

Hay có người nói "tụi em dùng outbox nên có distributed transaction". Outbox chỉ bảo đảm event không mất. Kho hết hàng thì ai huỷ đơn, tiền trừ rồi thì ai hoàn, những câu đó vẫn do saga trả lời.

## Bài tập

### Bài 1: "Đã nhất quán vì có @Transactional"

AI viết hàm đặt hàng này kèm câu trên. Kể ra các cách dữ liệu có thể lệch nhau, rồi sửa.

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
`kafka.send` chạy trước khi commit. Commit lỗi thì event đã đi, kho giữ hàng cho một đơn không tồn tại. Ngược lại, commit xong mà broker lỗi thì kho không biết có đơn.

`paymentClient.charge` nằm trong transaction. Trừ tiền xong mà commit lỗi thì khách mất tiền và không có đơn. HTTP chậm còn giữ connection cùng các khoá của transaction trong suốt thời gian chờ.

Sửa: trong transaction chỉ lưu đơn `PENDING` và dòng outbox. Trừ tiền thành một bước riêng của saga, gửi kèm idempotency key. Kết quả quay về bằng event, đơn chuyển sang `CONFIRMED` hoặc chạy các bước bù.
::::

### Bài 2: Xếp năm bước của một đơn hàng

Có năm việc: tạo đơn, giữ tồn kho, trừ tiền, cộng điểm thưởng, tạo vận đơn với đối tác giao hàng (đã tạo thì không huỷ được). Xếp thứ tự, chỉ ra pivot, bước bù của từng bước, và chọn choreography hay orchestration.

::::deep[Lời giải Bài 2]
| # | Bước | Bù | Loại |
| --- | --- | --- | --- |
| 1 | Order: đơn `PENDING` | `REJECTED` | bù được |
| 2 | Inventory: `reserved += qty` | nhả giữ chỗ | bù được |
| 3 | Payment: trừ tiền | | pivot |
| 4 | Inventory: `reserved → sold` | | thử tới khi xong |
| 5 | Loyalty: cộng điểm | | thử tới khi xong |
| 6 | Shipping: tạo vận đơn, kèm idempotency key | | thử tới khi xong |
| 7 | Order: `CONFIRMED` | | thử tới khi xong |

Năm việc thành bảy bước vì kho và đơn đều được chạm hai lần. Có tiền và có đối tác ngoài, nên chọn orchestration. Khách bấm huỷ trước bước 3 thì chạy bù bước 2 rồi bước 1. Sau bước 3 thì đó là một luồng hoàn tiền riêng.
::::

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
