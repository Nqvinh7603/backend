---
title: "Saga thiếu isolation: bạn chống lost update thế nào, và khi nào dùng TCC thay vì saga?"
level: senior
access: pro
order: 180
tags: [saga, tcc, isolation, concurrency]
posts: [distributed-transaction-saga-2pc-outbox]
related: [saga-orchestration-vs-choreography, two-phase-commit-drawbacks, idempotency-key-external-call-timeout]
---

## Trả lời ngắn

Vì các bước của saga commit riêng lẻ, saga khác có thể đọc hoặc ghi đè trạng thái trung gian. Chống bằng countermeasure: semantic lock (đặt trạng thái `*_PENDING`, saga khác thấy thì thất bại nhanh hoặc chờ), commutative update, kiểm version, đổi thứ tự bước. TCC (Try–Confirm–Cancel) phù hợp khi tài nguyên giữ chỗ được (tiền, tồn kho, ghế) và không muốn ai thấy trạng thái "đã trừ rồi hoàn".

## Giải thích sâu

### Countermeasure cho saga

- **Semantic lock**: bước đầu đặt `order.status = APPROVAL_PENDING`; bước khác gặp trạng thái này thì trả lỗi để client retry. Cần timeout để không kẹt vĩnh viễn.
- **Commutative update**: `balance = balance - 100` thay vì ghi đè số dư đọc trước đó.
- **Version / optimistic lock**: `UPDATE … WHERE version = ?`, lệch thì đọc lại.
- **Reread value**: đọc lại trước khi ghi ở bước sau.
- **Đổi thứ tự bước** để giảm dirty read: bước có thể thất bại đặt trước bước làm lộ dữ liệu ra ngoài.

### TCC

```text
Try:     giữ chỗ (frozen = frozen + 100), chưa trừ thật
Confirm: available -= 100, frozen -= 100
Cancel:  frozen -= 100
```

Người khác không thấy tiền "đã trừ rồi hoàn", chỉ thấy phần bị giữ. Đổi lại mỗi service viết ba API và phải xử lý:
- **Empty rollback**: Cancel tới mà Try chưa từng chạy (Try bị timeout) → ghi nhận và trả thành công.
- **Suspension**: Try tới sau Cancel → phải từ chối, nếu không tài nguyên bị giữ mãi.
- **Idempotency**: Confirm/Cancel bị gọi lại nhiều lần.

Saga dễ cài hơn khi bước không giữ chỗ được (gọi API đối tác) hoặc chấp nhận trạng thái trung gian hiện ra.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Ai điều phối TCC?" → transaction coordinator (Seata TCC mode) hoặc orchestrator tự viết, lưu trạng thái từng nhánh.
- Ý Senior: chọn countermeasure theo rủi ro nghiệp vụ, không áp hết cho mọi saga.
- Liên hệ thực tế: giữ ghế có hạn chính là dạng Try, thanh toán xong là Confirm, job hết hạn là Cancel.
- **Hiểu lầm thường gặp:** TCC là 2PC nên chậm như 2PC. TCC không giữ lock DB qua mạng; nó giữ chỗ ở mức nghiệp vụ.
