---
title: "Saga là gì? Orchestration hay choreography, và compensation khác rollback thế nào?"
level: mid
access: pro
order: 420
subtopic: distributed-transactions
tags: [saga, distributed-transaction, compensation]
posts: [distributed-transaction-saga-2pc-outbox]
related: [saga-isolation-semantic-lock-tcc, kafka-dual-write-outbox, two-phase-commit-drawbacks]
quiz:
  question: "Bước giao hàng thất bại sau khi bước thanh toán đã trừ tiền xong. Compensation cho bước thanh toán là gì?"
  options:
    - "Rollback transaction trừ tiền, vì nó vẫn mở chờ cả saga xong"
    - "Xoá dòng thanh toán khỏi DB như chưa từng xảy ra"
    - "Không cần làm gì, broker tự huỷ các event đã phát"
    - "Một transaction nghiệp vụ mới như `RefundPayment`, retry được và idempotent"
  answer: 3
  why: "Mỗi bước saga đã commit cục bộ nên không còn gì để rollback; compensation là một nghiệp vụ mới để bù lại. Xoá dữ liệu thì mất dấu vết, trong khi tiền đã thật sự bị trừ."
---

## Trả lời ngắn

**Saga** chia giao dịch xuyên service thành **chuỗi transaction cục bộ**; bước nào lỗi thì chạy **compensation** (bước bù) cho các bước đã xong. **Choreography** (service nghe event của nhau) cho luồng ngắn; **orchestration** (Temporal, Camunda ra lệnh từng bước) cho luồng dài, có nhánh, cần audit.

```mermaid
flowchart TD
  R["ReserveSeat"] --> P["ChargePayment: pivot"]
  P -->|"thất bại"| B["Bù: Release ghế"]
  P -->|"thành công"| I["IssueTicket: retry tới xong"]
  I --> E["SendEmail: retry"]
```

**3 ý phải nói:**

1. Saga = **chuỗi transaction cục bộ + compensation**; **choreography** cho ít bước tuyến tính, **orchestration** cho luồng dài, có nhánh, timeout.
2. **Compensation không phải rollback**: là transaction nghiệp vụ mới (`RefundPayment`), phải **retry được và idempotent**; có việc không bù được.
3. **Pivot transaction**: trước pivot mọi bước **bù được**, sau pivot mọi bước **retry được** tới khi thành công.

## 1. Hai kiểu so với nhau thế nào?

| | Choreography | Orchestration |
|---|---|---|
| Luồng tổng thể | Rải rác, khó thấy | Nằm ở một chỗ |
| Coupling | Service biết event của nhau | Service chỉ biết orchestrator |
| Debug, audit | Khó, cần tracing tốt | Dễ, có lịch sử từng bước |
| Rủi ro | Vòng event, "ai xử lý bù?" | Orchestrator thành nút thắt, logic dồn vào |

Luồng quá phức tạp có thể là dấu hiệu **ranh giới service sai**.

## 2. Compensation khác rollback ở đâu?

- **Rollback**: xoá như chưa từng xảy ra, trong một DB.
- **Compensation** (`RefundPayment` cho `ChargePayment`): một **transaction nghiệp vụ mới** đảo ngược hiệu ứng.
- Có thể thất bại → phải **retry được và idempotent**.
- Có việc **không bù được**: email đã gửi, hàng đã giao; người khác có thể đã thấy trạng thái trung gian.

## 3. Pivot transaction là gì?

Bước quyết định đi hay dừng: thành công thì saga phải chạy tới cuối.

- **Trước pivot**: mọi bước phải **bù được**.
- **Sau pivot**: mọi bước phải **retry được** tới khi thành công.

```text
ReserveSeat (bù: Release) → ChargePayment [pivot] → IssueTicket (retry) → SendEmail (retry)
```

Đặt bước dễ thất bại (thanh toán) làm pivot; đẩy bước không huỷ được (gọi đối tác, email) và bước tăng giá trị (cộng điểm) ra sau pivot.

## Câu hỏi nối tiếp

- **Saga thiếu isolation, chống lost update thế nào?** Semantic lock, commutative update, version.
- **Không mất message giữa các bước?** Mỗi bước gửi lệnh/event qua **outbox**; mỗi bước idempotent vì sẽ bị gửi lại.
- **Bẫy:** "Saga cho ACID như 2PC." Saga chỉ có ACD, không có isolation; trạng thái trung gian luôn nhìn thấy được.

::::deep[Lưu trạng thái saga bền]
Orchestrator có thể restart giữa chừng. Trạng thái saga (bước hiện tại, kết quả từng bước, deadline) phải nằm ở **bảng saga hoặc workflow engine**, không chỉ trong bộ nhớ, để tiếp tục đúng chỗ sau khi khởi động lại. Bước chờ bên ngoài (đợi IPN, đợi đối tác) cần **timeout** rõ ràng dẫn tới compensation hoặc chuyển người xử lý.
::::

::::deep[Một bước saga và bước bù viết thế nào cho đúng]
```java
@Transactional   // một transaction cục bộ: đổi trạng thái + ghi outbox, không gọi mạng ở đây
public void onPaymentFailed(PaymentFailed e) {
    Saga saga = sagas.findById(e.sagaId()).orElseThrow();
    if (saga.isCompensating()) return;                 // event lặp: bỏ qua (idempotent)
    saga.startCompensation("payment failed: " + e.reason());
    outbox.save(new ReleaseSeat(saga.id(), saga.seatId()));   // lệnh bù đi qua outbox
}

// Phía seat-service: bước bù cũng phải idempotent
@Transactional
public void handle(ReleaseSeat cmd) {
    if (processed.existsById(cmd.commandId())) return;
    seats.release(cmd.seatId());                      // ghế chưa giữ hoặc đã nhả: không lỗi
    processed.save(new Processed(cmd.commandId()));
}
```

Ba điều phải đúng: thay đổi trạng thái và lệnh gửi đi nằm **trong cùng transaction** (outbox), **mọi handler idempotent** vì broker giao ít nhất một lần, và bước bù **không được thất bại vĩnh viễn** (retry có backoff; quá số lần thì đưa vào hàng chờ cho người xử lý).
::::
