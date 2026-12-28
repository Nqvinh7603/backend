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
### ACID trong distributed transaction
Trong một database, transaction có đủ ACID. Qua nhiều service, ta cố giữ atomicity, còn isolation gần như mất vì mỗi bước commit ngay.

- Atomicity là mục tiêu chính của distributed transaction.
- Từng transaction cục bộ tự lo consistency và durability.
- Thiếu isolation, saga khác thấy được dữ liệu dở dang.
- C trong CAP là đọc thấy lần ghi mới nhất, khác C của ACID.

### Two-phase commit (2PC)
Coordinator hỏi mọi bên đã sẵn sàng chưa, tất cả trả lời yes thì mới ra lệnh commit. Các bên phải giữ khoá trong lúc chờ lệnh.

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

### So sánh 2PC, TCC và saga
Từ 2PC tới saga, hệ thống giữ khoá ít hơn nên chạy đồng thời tốt hơn. Đổi lại, ứng dụng phải tự xử lý nhiều hơn và dữ liệu lệch tạm thời lâu hơn.

| Mô hình | Cách làm | Hợp khi |
| --- | --- | --- |
| 2PC / XA | Prepare rồi commit | Ít database, tải thấp |
| TCC | Try, Confirm, Cancel | Giữ chỗ tiền, kho, ghế |
| Saga | Transaction cục bộ và bước bù | Nhiều bước, nhiều service |

### Saga và pivot transaction
**Saga** là chuỗi transaction cục bộ, bước nào lỗi thì chạy **compensation** cho các bước trước. **Pivot** là bước mà qua được thì saga phải chạy tới cùng.

```mermaid
flowchart TD
  A["createOrder: bù được"] --> B["createTicket: bù được"]
  B --> C{"authorizeCreditCard: pivot"}
  C -->|lỗi| D["Bù ngược: rejectTicket, rejectOrder"]
  C -->|"thành công"| E["approveTicket, approveOrder"]
  E --> F["Retry tới khi xong"]
```

### Xử lý thiếu isolation trong saga
Saga khác có thể đọc hoặc ghi đè dữ liệu dở dang, nên phải chặn việc đó từ lúc thiết kế.

- Semantic lock đặt đơn ở `PENDING`, luồng khác phải đợi.
- Cột version phát hiện ghi đè: `UPDATE ... WHERE version = ?`.
- Việc khó đòi lại như cộng điểm thưởng đặt sau pivot.
- Đọc lại dữ liệu trước khi ghi, nếu đã đổi thì làm lại.

### Transactional outbox giải quyết dual write
Ghi database rồi gửi message là ghi hai nơi, một nơi có thể lỗi. **Transactional outbox** lưu message vào bảng `outbox` trong cùng transaction, relay gửi sau.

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
- Distributed transaction giữ dữ liệu đúng, không giúp tăng TPS.
- Tính nhất quán giảm dần từ 2PC, TCC tới saga.
- Bước trước pivot phải bù được, bước sau pivot phải retry được.
- Mọi bước, bước bù và consumer phải idempotent.
### Điểm phỏng vấn
- Nhược điểm của 2PC? → Giữ khoá lâu và bị kẹt khi coordinator chết.
- Pivot transaction là gì? → Bước mà qua được thì saga phải chạy tới cùng.
- Outbox có phải distributed transaction không? → Không, nó chỉ giải quyết dual write.
### Lỗi thường gặp
- Coi compensation là rollback, trong khi nó là giao dịch mới và có thể lỗi.
- Đặt bước không rút lại được như gửi email trước pivot.
- Nghĩ rằng có outbox là đủ, không cần saga.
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

## Two-phase commit (2PC) giữa nhiều database

Cách đầu tiên là dựng lại một transaction chung cho cả ba database. Two-phase commit (2PC) làm đúng việc đó. Một coordinator hỏi từng bên "chuẩn bị xong chưa", bên nào cũng trả lời rồi thì ra lệnh commit.

Vấn đề nằm ở khoảng giữa hai pha. Bên nào đã trả lời "xong" thì phải giữ khoá để chờ lệnh, và nếu coordinator chết đúng lúc này thì khoá không được nhả. Càng nhiều bên tham gia thì càng nhiều khoá phải chờ nhau. Kafka, Redis và API của ngân hàng cũng không tham gia được vào kiểu này. Mình chỉ nghĩ tới 2PC khi có hai ba database cùng hỗ trợ XA và tải thấp.

## TCC: Try giữ chỗ, rồi Confirm hoặc Cancel

Có những thứ giữ chỗ được, như tiền trong ví, ghế trên máy bay, hàng trong kho. Với chúng có TCC: Try giữ chỗ, mọi bên giữ được thì Confirm, có bên không được thì Cancel để nhả ra. Khoá nằm ở một cột nghiệp vụ như `reserved`, không giữ transaction của database.

Cái giá là mỗi service phải viết ba hàm thay cho một, và phải xử lý message tới sai thứ tự. Cancel có thể tới khi Try chưa từng chạy, lúc đó nó không được trả lại thứ chưa giữ. Try cũng có thể tới sau Cancel, và phải bị từ chối, nếu không chỗ đó bị giữ mãi.

## Saga: transaction cục bộ, bước bù và pivot

Phần lớn luồng đặt hàng dùng saga. Mỗi service commit ngay phần của mình rồi báo cho bước kế. Bước nào lỗi thì chạy các bước bù theo chiều ngược lại: nhả hàng, huỷ đơn.

Bước bù là một giao dịch mới. Hoàn tiền không xoá đi lần trừ tiền, sao kê của khách có hai dòng, và lần hoàn cũng có thể lỗi rồi phải thử lại. Vì vậy thứ tự các bước quan trọng hơn code của từng bước. Trong chuỗi có một bước mà qua được thì saga phải chạy tới cùng, gọi là pivot. Với đơn hàng, đó thường là trừ tiền. Trước nó chỉ đặt những việc nhả ra được. Sau nó đặt những việc chắc chắn làm được nếu thử đủ lần, và cả những việc không rút lại được, như gửi email hay tạo vận đơn.

Các bước commit riêng nên người khác nhìn thấy đơn lúc còn dở. Đặt trạng thái `PENDING` cho đơn ngay từ bước đầu, và luồng nào muốn sửa đơn thì phải đợi nó ra khỏi trạng thái đó. Cộng điểm thưởng thì để sau pivot, vì điểm đã tiêu rồi thì khó đòi lại.

Còn phải chọn cách gọi bước tiếp theo. Nếu chỉ có hai ba bước nối tiếp nhau thì để mỗi service nghe event rồi tự làm, gọi là choreography. Nhiều hơn, hoặc có rẽ nhánh, có timeout, thì nên có một nơi giữ trạng thái và điều phối (orchestration), tự viết hoặc dùng Temporal, Camunda. Khi cần biết một đơn đang kẹt ở bước nào, bạn chỉ phải xem một nơi.

## Transactional outbox: lưu đơn và event cùng lúc

Quay lại 340 đơn mà kho không nhận được ở đầu bài. Lưu vào database rồi gửi sang broker là ghi hai nơi, và saga nào chạy bằng message cũng gặp vấn đề này ở từng bước. Transactional outbox giải quyết bằng cách ghi event vào một bảng trong cùng transaction với đơn.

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

Nhiều người nhầm rằng dùng outbox là đã có distributed transaction. Outbox chỉ bảo đảm event không mất. Huỷ đơn khi kho hết hàng và hoàn tiền khi đã trừ vẫn là việc của saga.

## Bài tập

### Bài 1: Tìm lỗi gọi Kafka và HTTP trong @Transactional

AI viết hàm đặt hàng này kèm câu "đã nhất quán vì có @Transactional". Kể ra các cách dữ liệu có thể lệch nhau, rồi sửa.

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

### Bài 2: Xếp thứ tự bước và chọn pivot cho saga đặt hàng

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
