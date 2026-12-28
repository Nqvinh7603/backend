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

Mỗi bước saga commit riêng, nên saga khác thấy hoặc ghi đè được trạng thái dở dang. Chặn bằng semantic lock hoặc version; dùng TCC khi tài nguyên giữ chỗ được.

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

## 1. Trạng thái `APPROVAL_PENDING` chặn saga khác sửa cùng đơn

Đơn 42 vừa được tạo, bước trừ tiền còn đang chạy thì khách bấm huỷ. Saga huỷ đổi đơn sang `CANCELLED`, vài giây sau saga đặt hàng ghi đè thành `APPROVED`. Khách đã huỷ mà vẫn bị trừ tiền.

Với semantic lock, bước đầu của saga đặt `status = APPROVAL_PENDING`, saga khác thấy vậy thì chờ hoặc từ chối. Trạng thái đó cần timeout, nếu không đơn sẽ kẹt mãi khi saga chết.

Với số dư, viết `balance = balance - 100` thay vì ghi đè số đã đọc. Dữ liệu khác thì thêm `WHERE version = ?`, lệch thì đọc lại. Nâng isolation level của từng DB không giúp được, vì hai saga đụng nhau giữa các transaction đã commit.

## 2. TCC giữ chỗ trước, trừ thật sau

```text
Try:     available -= 100, frozen += 100   // chỉ khi available >= 100
Confirm: frozen -= 100                     // trừ thật
Cancel:  frozen -= 100, available += 100   // nhả phần giữ
```

Saga trừ tiền luôn rồi hoàn lại nếu bước sau lỗi. Với TCC, tiền chỉ bị giữ cho tới khi mọi bên đồng ý. Chọn TCC cho số dư, tồn kho, ghế. Bước không giữ chỗ được, như gọi API đối tác, thì dùng saga.

## 3. Cancel có thể tới trước Try

Try bị timeout nên bên điều phối gửi Cancel, và Cancel tới trước. Service ghi nhận Cancel rồi trả thành công, và từ chối Try tới muộn, nếu không 100 đồng kia bị giữ mãi. Confirm và Cancel có thể bị gọi lại nên phải idempotent.

## Câu hỏi nối tiếp

- **Khi nào saga là đủ?** Khi nghiệp vụ chấp nhận lộ trạng thái dở dang.
- **Áp mọi cách chống cho mọi saga?** Không, chọn theo rủi ro nghiệp vụ.
- **Bẫy:** TCC trông giống 2PC nhưng không giữ lock DB qua mạng. Mỗi bước là một transaction ngắn.
