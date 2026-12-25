---
title: "Saga thiếu isolation: bạn chống lost update thế nào, và khi nào dùng TCC thay vì saga?"
level: senior
access: max
order: 430
subtopic: distributed-transactions
tier: extended
tags: [saga, tcc, isolation, concurrency]
posts: [distributed-transaction-saga-2pc-outbox]
related: [saga-orchestration-vs-choreography, two-phase-commit-drawbacks, idempotency-key-external-call-timeout]
quiz:
  question: "Saga đặt hàng đang ở bước giữa thì một saga huỷ đơn chạy song song và ghi đè trạng thái của cùng đơn đó. Countermeasure nào hợp lý?"
  options:
    - "Bọc cả saga trong một transaction DB để có isolation"
    - "Nâng isolation level của từng service lên SERIALIZABLE"
    - "Semantic lock: trạng thái `*_PENDING` có timeout chặn saga khác"
    - "Chạy compensation ngay khi thấy saga khác chạm vào cùng đơn"
  answer: 2
  why: "Mỗi bước saga commit riêng nên isolation level cục bộ không che được trạng thái trung gian giữa các bước. Semantic lock đánh dấu đơn đang dở để saga khác biết mà chờ hoặc từ chối."
  wrong:
    - "Saga trải qua nhiều service, mỗi service một DB, nên không transaction DB nào bọc được hết. Vì vậy mới cần saga."
    - "Isolation level chỉ có tác dụng trong một transaction cục bộ. Giữa hai bước đã commit, saga khác vẫn thấy và ghi đè."
    - "Lúc phát hiện thì trạng thái đã bị ghi đè rồi. Compensation để bù bước lỗi, không ngăn được hai saga đụng nhau."
---

## Trả lời ngắn

Mỗi bước saga **commit riêng**, nên saga khác **thấy hoặc ghi đè trạng thái dở dang**. Chống bằng **semantic lock**, **version**, hoặc **TCC** khi tài nguyên **giữ chỗ được** (tiền, tồn kho, ghế).

```mermaid
flowchart TD
  S["Bước saga commit riêng"] --> L["Trạng thái trung gian lộ ra"]
  L --> K["Countermeasure: semantic lock, version"]
  L --> T["TCC Try: giữ chỗ"]
  T -->|"mọi bên ổn"| C["Confirm: trừ thật"]
  T -->|"có bên lỗi"| X["Cancel: nhả phần giữ"]
```

**3 ý phải nói:**

1. Saga không có isolation.
2. Semantic lock có timeout.
3. TCC: giữ chỗ rồi xác nhận hoặc huỷ.

## 1. Có những cách chống nào?

Giống treo biển "đang sửa" lên cửa phòng: người khác thấy biển thì chờ, không xông vào.

- **Semantic lock**: bước đầu đặt `order.status = APPROVAL_PENDING`; saga khác gặp trạng thái này thì chờ hoặc từ chối. Cần **timeout** để không kẹt mãi.
- **Cập nhật giao hoán**: `balance = balance - 100` thay vì ghi đè số dư đã đọc.
- **Version**: `UPDATE … WHERE version = ?`, lệch thì đọc lại.

Nâng isolation level từng DB không giúp được: trạng thái dở dang nằm **giữa** các transaction.

## 2. TCC hoạt động thế nào?

```text
Try:     available -= 100, frozen += 100   // chỉ khi available >= 100
Confirm: frozen -= 100                     // trừ thật
Cancel:  frozen -= 100, available += 100   // nhả phần giữ
```

Người khác **không thấy tiền "đã trừ rồi hoàn"**, chỉ thấy phần bị giữ.

## 3. TCC phải xử lý những ca khó nào?

- **Cancel tới mà Try chưa chạy** (Try bị timeout): ghi nhận và trả thành công.
- **Try tới sau Cancel**: phải từ chối, nếu không tài nguyên bị giữ mãi.
- Confirm, Cancel bị gọi lại nhiều lần: phải idempotent.

## Câu hỏi nối tiếp

- **Khi nào dùng saga thay TCC?** Bước không giữ chỗ được (gọi API đối tác), hoặc chấp nhận trạng thái dở dang hiện ra.
- **Áp mọi cách chống cho mọi saga?** Không: chọn theo rủi ro nghiệp vụ.
- **Bẫy:** "TCC là 2PC nên chậm như 2PC." TCC không giữ lock DB qua mạng; nó giữ chỗ ở mức nghiệp vụ.
