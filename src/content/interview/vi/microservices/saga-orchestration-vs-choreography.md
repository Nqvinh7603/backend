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
  question: "Bước pivot tạo vận đơn bị từ chối hẳn, sau khi bước thanh toán (trước pivot) đã trừ tiền. Compensation cho bước thanh toán là gì?"
  options:
    - "Rollback transaction trừ tiền, vì nó vẫn mở chờ cả saga xong"
    - "Xoá dòng thanh toán khỏi DB như chưa từng xảy ra"
    - "Không cần làm gì, broker tự huỷ các event đã phát"
    - "Một transaction nghiệp vụ mới như `RefundPayment`, retry được và idempotent"
  answer: 3
  why: "Mỗi bước saga đã commit cục bộ nên không còn gì để rollback; compensation là một nghiệp vụ mới để bù lại. Xoá dữ liệu thì mất dấu vết, trong khi tiền đã thật sự bị trừ."
  wrong:
    - "Bước thanh toán đã commit cục bộ từ trước, không còn transaction nào mở để rollback."
    - "Tiền đã bị trừ thật, xoá dòng chỉ làm mất dấu vết kế toán chứ tiền không quay về khách."
    - "Broker chỉ chuyển message, không biết nghiệp vụ. Event đã phát và đã được xử lý thì không rút lại được."
---

## Trả lời ngắn

**Saga** chia transaction xuyên service thành **chuỗi transaction cục bộ**; bước nào lỗi thì chạy **bước bù** (compensation). **Choreography** hợp luồng ngắn; **orchestration** hợp luồng dài, có nhánh, cần audit.

```mermaid
flowchart TD
  R["ReserveSeat"] --> P["ChargePayment: pivot"]
  P -->|"thất bại"| B["Bù: Release ghế"]
  P -->|"thành công"| I["IssueTicket: retry tới xong"]
  I --> E["SendEmail: retry"]
```

**3 ý phải nói:**

1. Bước bù là nghiệp vụ mới, không phải rollback.
2. Trước pivot bù được, sau pivot retry.
3. Luồng dài thì dùng orchestrator.

## 1. Hai kiểu so với nhau thế nào?

Choreography như nhóm nhảy tự nghe nhạc mà vào nhịp; orchestration như dàn nhạc có nhạc trưởng chỉ từng người.

| | Choreography | Orchestration |
|---|---|---|
| Cách chạy | service nghe event của nhau | orchestrator (Temporal, Camunda) ra lệnh |
| Luồng tổng thể | rải rác, khó thấy | nằm ở một chỗ |
| Debug, audit | khó, cần tracing | dễ, có lịch sử từng bước |

## 2. Bước bù khác rollback ở đâu?

- Bước thanh toán **đã commit**, không còn gì để rollback.
- Bước bù là **transaction nghiệp vụ mới**, ví dụ `RefundPayment` cho `ChargePayment`.
- Nó có thể lỗi nên phải **retry được và idempotent**. Xoá dòng thanh toán thì mất dấu vết, trong khi tiền đã bị trừ thật.

## 3. Pivot transaction là gì?

Bước quyết định đi hay dừng: thành công thì saga phải chạy tới cuối.

- **Trước pivot**: mọi bước phải bù được.
- **Sau pivot**: mọi bước phải retry tới khi thành công.

## Câu hỏi nối tiếp

- **Không mất message giữa các bước?** Mỗi bước gửi lệnh hoặc event qua **outbox**, và idempotent vì sẽ bị gửi lại.
- **Luồng choreography rối như mạng nhện?** Có thể là dấu hiệu ranh giới service sai, hoặc nên chuyển sang orchestrator.
- **Bẫy:** "Saga cho ACID như 2PC." Saga không có isolation; trạng thái dở dang luôn nhìn thấy được.
