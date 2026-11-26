---
title: "Saga là gì? Orchestration hay choreography, và compensation khác rollback thế nào?"
level: senior
access: pro
order: 170
tags: [saga, distributed-transaction, compensation]
posts: [distributed-transaction-saga-2pc-outbox]
related: [saga-isolation-semantic-lock-tcc, kafka-dual-write-outbox, two-phase-commit-drawbacks]
---

## Trả lời ngắn

Saga chia một giao dịch xuyên service thành chuỗi transaction cục bộ; bước nào thất bại thì chạy compensation cho các bước đã xong. Choreography: service nghe event của nhau, hợp với ít bước tuyến tính. Orchestration: một orchestrator (thường là workflow engine như Temporal, Camunda) ra lệnh từng bước, hợp với nhiều bước, có nhánh, timeout, cần audit. Compensation không phải rollback: nó là transaction nghiệp vụ mới đảo ngược hiệu ứng, và người khác có thể đã thấy trạng thái trung gian.

## Giải thích sâu

### So sánh

| | Choreography | Orchestration |
|---|---|---|
| Luồng tổng thể | Rải rác, khó thấy | Nằm ở một chỗ |
| Coupling | Service biết event của nhau | Service chỉ biết orchestrator |
| Debug, audit | Khó, cần tracing tốt | Dễ, có lịch sử từng bước |
| Rủi ro | Vòng event, "ai xử lý bù?" | Orchestrator thành nút thắt, logic dồn vào |

Luồng quá phức tạp có thể là dấu hiệu ranh giới service sai.

### Compensation

Rollback xoá như chưa từng xảy ra trong một DB. Compensation (`RefundPayment` cho `ChargePayment`) là bước mới: có thể thất bại nên phải retry được và idempotent; có những việc không bù được (email đã gửi, hàng đã giao).

### Pivot transaction

Bước quyết định đi hay dừng: thành công thì saga phải chạy tới cuối. Trước pivot mọi bước phải **bù được**, sau pivot mọi bước phải **retry được** tới khi thành công. Hệ quả thiết kế: đặt bước dễ thất bại (thanh toán) làm pivot; đẩy bước không huỷ được (gọi đối tác, gửi email) và bước tăng giá trị (cộng điểm) ra sau pivot.

```text
ReserveSeat (bù: Release) -> ChargePayment [pivot] -> IssueTicket (retry) -> SendEmail (retry)
```

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Saga thiếu isolation, chống lost update thế nào?" → semantic lock, commutative update, version.
- Mỗi bước gửi lệnh/event qua outbox để không mất message; mỗi bước idempotent vì sẽ bị gửi lại.
- Ý Senior: lưu trạng thái saga bền (bảng saga hoặc engine) để tiếp tục sau khi orchestrator restart; có timeout cho bước chờ bên ngoài.
- **Hiểu lầm thường gặp:** saga cho tính chất ACID như 2PC. Saga chỉ cho ACD, không có isolation; trạng thái trung gian luôn nhìn thấy được.
