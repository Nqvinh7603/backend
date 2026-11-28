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

**Saga** chia một giao dịch xuyên service thành **chuỗi transaction cục bộ**; bước nào thất bại thì chạy **compensation** (bước bù) cho các bước đã xong. **Choreography**: service nghe event của nhau, hợp với ít bước tuyến tính. **Orchestration**: một orchestrator (thường là workflow engine như Temporal, Camunda) ra lệnh từng bước, hợp với nhiều bước, có nhánh, timeout, cần audit. Compensation **không phải rollback**.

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

## Tóm tắt

- Saga = chuỗi transaction cục bộ + compensation.
- Choreography cho luồng ngắn; orchestration cho luồng dài, có nhánh, cần audit.
- Compensation là bước nghiệp vụ mới, phải idempotent.
- Trước pivot bù được, sau pivot retry được.

## Câu hỏi nối tiếp

- **Saga thiếu isolation, chống lost update thế nào?** Semantic lock, commutative update, version.
- **Không mất message giữa các bước?** Mỗi bước gửi lệnh/event qua **outbox**; mỗi bước idempotent vì sẽ bị gửi lại.
- **Bẫy:** "Saga cho ACID như 2PC." Saga chỉ có ACD, không có isolation; trạng thái trung gian luôn nhìn thấy được.

::::deep[Lưu trạng thái saga bền]
Orchestrator có thể restart giữa chừng. Trạng thái saga (bước hiện tại, kết quả từng bước, deadline) phải nằm ở **bảng saga hoặc workflow engine**, không chỉ trong bộ nhớ, để tiếp tục đúng chỗ sau khi khởi động lại. Bước chờ bên ngoài (đợi IPN, đợi đối tác) cần **timeout** rõ ràng dẫn tới compensation hoặc chuyển người xử lý.
::::
