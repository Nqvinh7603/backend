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

Saga chia việc xuyên service thành chuỗi transaction cục bộ, bước nào lỗi thì chạy bước bù (compensation). Luồng ngắn dùng choreography, luồng dài có nhánh dùng orchestration.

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

## 1. Choreography và orchestration khác nhau thế nào?

Đặt một vé cần giữ ghế, thu tiền, xuất vé, gửi email, mỗi service commit trong DB riêng.

Với choreography, service thu tiền nghe event "đã giữ ghế" rồi tự chạy, xong lại phát event cho service sau. Hai ba bước thì gọn, nhiều hơn thì muốn biết đơn kẹt ở đâu phải lần theo trace.

Với orchestration, một orchestrator (Temporal, Camunda) ra lệnh từng bước và giữ lịch sử. Phải vận hành thêm một thành phần, đổi lại dễ debug và audit, nên chọn khi luồng dài hoặc có rẽ nhánh.

## 2. Compensation là một transaction nghiệp vụ mới

Ở luồng bán hàng, lúc vận đơn bị từ chối hẳn thì transaction thu tiền đã commit, không rollback được nữa. Phải chạy một nghiệp vụ mới là `RefundPayment`.

Đừng xoá dòng thanh toán, tiền đã trừ thật và kế toán cần dấu vết. Lệnh hoàn cũng có thể lỗi, nên phải retry được và idempotent.

## 3. Pivot: trước thì bù, sau thì retry

Trong hình, `ChargePayment` là pivot, bước quyết định saga đi tiếp hay dừng. Các bước trước nó, như giữ ghế, phải có cách bù. Qua được nó rồi thì xuất vé và gửi email chỉ có retry tới khi xong. Ở luồng bán hàng phía trên, pivot là bước tạo vận đơn.

## Câu hỏi nối tiếp

- **Làm sao không mất message giữa các bước?** Gửi qua outbox, bước nhận phải idempotent.
- **Choreography rối quá thì sao?** Xem lại ranh giới service, hoặc chuyển sang orchestrator.
- **Bẫy:** Saga không có isolation như ACID. Giữa hai bước, người khác đọc được đơn đã giữ ghế mà chưa trả tiền.
