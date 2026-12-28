---
title: "Gọi API tạo giao dịch bị timeout thì có gửi lại không, và claim idempotency key thế nào khi có lời gọi ra ngoài?"
level: senior
access: max
order: 340
subtopic: resilience
tier: extended
tags: [idempotency, timeout, distributed-systems]
posts: [idempotency-trong-he-thong-phan-tan, timeout-retry-va-circuit-breaker]
related: [idempotency-distributed-systems, timeout-retry-backoff-jitter, payment-reconciliation-late-ipn, idempotency-key-rest-api]
quiz:
  question: "Gọi API tạo giao dịch trừ tiền tới cổng thanh toán bị timeout, và cổng không hỗ trợ idempotency key. Nên làm gì?"
  options:
    - "Gửi lại ngay, vì timeout nghĩa là giao dịch đã thất bại"
    - "Báo khách thanh toán thất bại và cho họ bấm thanh toán lại"
    - "Huỷ đơn rồi tạo giao dịch mới với mã tham chiếu mới"
    - "Hỏi trạng thái theo mã tham chiếu, đánh dấu `UNKNOWN`, để đối soát chốt"
  answer: 3
  why: "Timeout là không biết: cổng có thể đã trừ tiền. Gửi lại hoặc cho khách trả lại khi không có key là cách trừ tiền hai lần; phải hỏi trạng thái và để đối soát chốt."
  wrong:
    - "Timeout chỉ là không nhận được trả lời. Cổng có thể đã trừ tiền, gửi lại là trừ lần hai."
    - "Chưa biết kết quả mà báo thất bại thì khách trả lại, trong khi lần đầu có thể đã bị trừ tiền."
    - "Mã tham chiếu mới làm mất dấu giao dịch cũ. Nếu giao dịch đó đã thành công thì khách bị trừ tiền cho một đơn đã huỷ."
---

## Trả lời ngắn

Timeout nghĩa là chưa biết kết quả. Chỉ gửi lại khi có idempotency key. Không có thì hỏi trạng thái theo mã tham chiếu, vẫn chưa rõ thì đánh dấu `UNKNOWN` chờ đối soát.

```mermaid
flowchart TD
  T["Gọi ngoài bị timeout"] --> K["Có idempotency key?"]
  K -->|"có"| R["Gửi lại cùng key"]
  K -->|"không"| Q["Query trạng thái theo mã"]
  Q -->|"vẫn không rõ"| U["UNKNOWN, chờ đối soát"]
```

**3 ý phải nói:**

1. Timeout không phải thất bại.
2. Không giữ transaction khi chờ HTTP.
3. Không có key thì chỉ hỏi.

## 1. `Read timed out` không cho biết tiền đã trừ hay chưa

Log ghi `SocketTimeoutException: Read timed out` khi gọi cổng thanh toán. Request đã đi, chỉ có response chưa về. Cổng có thể đã trừ tiền, nên gửi lại không kèm key dễ trừ lần hai.

Connect timeout thì retry an toàn hơn, vì kết nối chưa mở được nên request chưa đi.

## 2. Lưu key trước và sau lời gọi HTTP bằng hai transaction

Giữ transaction mở trong lúc chờ cổng sẽ chiếm một connection của pool. Vì vậy commit key trước, gọi cổng, rồi lưu kết quả trong transaction thứ hai:

```text
1. INSERT key(status=IN_PROGRESS, locked_until=now()+30s)   -- commit
2. Gọi API ngoài, gửi kèm header Idempotency-Key
3. UPDATE status=COMPLETED, response=...                     -- commit
```

Request trùng khi key còn `IN_PROGRESS` nhận `409`. Cùng key mà body khác nhận `422`.

Nếu process chết giữa bước 2 và 3, lần gọi sau chờ qua `locked_until` rồi làm tiếp với cùng key; cổng nhận ra key nên không trừ thêm. Đặt HTTP timeout ngắn hơn 30 giây để khóa không hết hạn khi request đầu còn chờ.

## 3. Giao dịch `UNKNOWN` chờ job hỏi lại cổng

Màn hình hiện "đang xử lý" và khóa nút thanh toán. Một job định kỳ hỏi cổng theo mã tham chiếu rồi chuyển sang `SUCCESS` hoặc `FAILED`. Hỏi N lần chưa rõ thì chờ đối soát cuối ngày.

## Câu hỏi nối tiếp

- **Đối tác không hỗ trợ key?** Gửi mã tham chiếu làm id duy nhất nếu được; không thì chỉ hỏi trạng thái.
- **Mọi thứ trong một DB thì sao?** Claim key, đổi dữ liệu và lưu response trong cùng một transaction là đủ.
- **Bẫy:** Timeout mà báo khách "thanh toán thất bại" thì khách trả lại và có thể bị trừ tiền hai lần.
