---
title: "Saga thiếu isolation: bạn chống lost update thế nào, và khi nào dùng TCC thay vì saga?"
level: senior
access: pro
order: 430
subtopic: distributed-transactions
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
---

## Trả lời ngắn

Các bước của saga **commit riêng lẻ**, nên saga khác có thể **đọc hoặc ghi đè trạng thái trung gian**. Chống bằng **countermeasure** (semantic lock, commutative update, version, đổi thứ tự bước), hoặc **TCC** (Try–Confirm–Cancel) khi tài nguyên **giữ chỗ được** như tiền, tồn kho, ghế.

```mermaid
flowchart TD
  S["Bước saga commit riêng"] --> L["Trạng thái trung gian lộ ra"]
  L --> K["Countermeasure: semantic lock, version"]
  L --> T["TCC Try: giữ chỗ"]
  T -->|"mọi bên ổn"| C["Confirm: trừ thật"]
  T -->|"có bên lỗi"| X["Cancel: nhả phần giữ"]
```

**3 ý phải nói:**

1. Saga **thiếu isolation**: mỗi bước commit riêng nên saga khác **thấy hoặc ghi đè trạng thái trung gian**.
2. Countermeasure: **semantic lock** (`*_PENDING` có timeout), **commutative update**, **version**, đổi thứ tự bước.
3. **TCC** giữ chỗ rồi Confirm/Cancel, không ai thấy "đã trừ rồi hoàn"; phải xử lý **empty rollback, suspension, idempotency**.

## 1. Có những countermeasure nào?

- **Semantic lock**: bước đầu đặt `order.status = APPROVAL_PENDING`; bước khác gặp trạng thái này thì trả lỗi để client retry. Cần **timeout** để không kẹt mãi.
- **Commutative update** (cập nhật giao hoán): `balance = balance - 100` thay vì ghi đè số dư đã đọc.
- **Version / optimistic lock**: `UPDATE … WHERE version = ?`, lệch thì đọc lại.
- **Reread value**: đọc lại trước khi ghi ở bước sau.
- **Đổi thứ tự bước**: bước có thể thất bại đặt trước bước làm lộ dữ liệu ra ngoài.

## 2. TCC hoạt động thế nào?

```text
Try:     frozen = frozen + 100        // giữ chỗ, chưa trừ thật
Confirm: available -= 100, frozen -= 100
Cancel:  frozen -= 100
```

Người khác **không thấy tiền "đã trừ rồi hoàn"**, chỉ thấy phần bị giữ.

## 3. TCC phải xử lý những ca khó nào?

- **Empty rollback**: Cancel tới mà Try chưa từng chạy (Try bị timeout) → ghi nhận và **trả thành công**.
- **Suspension**: Try tới **sau** Cancel → phải **từ chối**, nếu không tài nguyên bị giữ mãi.
- **Idempotency**: Confirm/Cancel bị gọi lại nhiều lần.

## 4. Khi nào chọn saga thay vì TCC?

- Bước **không giữ chỗ được** (gọi API đối tác).
- Chấp nhận trạng thái trung gian hiện ra.
- Mỗi service không muốn viết ba API.

## Câu hỏi nối tiếp

- **Ai điều phối TCC?** Transaction coordinator (Seata TCC mode) hoặc orchestrator tự viết, lưu trạng thái từng nhánh.
- **Áp mọi countermeasure cho mọi saga?** Không: chọn theo rủi ro nghiệp vụ.
- **Bẫy:** "TCC là 2PC nên chậm như 2PC." TCC không giữ lock DB qua mạng; nó giữ chỗ ở mức nghiệp vụ.

::::deep[TCC trong đời thực: giữ ghế có hạn]
Giữ ghế 20 phút khi khách vào trang thanh toán chính là **Try**; thanh toán thành công là **Confirm**; job hết hạn nhả ghế là **Cancel**. Ca suspension ở đây: IPN thành công tới sau khi job đã nhả ghế. Vì vậy phải ghi nhận "đã Cancel" bền vững và quyết định rõ: tiền vẫn ghi nhận, thử giữ ghế khác hoặc hoàn tiền, không âm thầm giữ lại ghế đã nhả.
::::
