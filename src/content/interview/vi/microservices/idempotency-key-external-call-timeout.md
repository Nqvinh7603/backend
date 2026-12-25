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

**Timeout nghĩa là "không biết"**: bên kia có thể đã xử lý. Chỉ gửi lại khi có **idempotency key**; không có thì **hỏi trạng thái** theo mã của mình, đánh dấu **`UNKNOWN`** chờ **đối soát**.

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

## 1. Vì sao không cứ thế gửi lại?

Giống gửi tiền qua bưu điện mà mất biên lai: chưa biết tiền đã tới chưa thì gửi thêm lần nữa có thể thành trả hai lần. Phải hỏi bưu điện trước.

- **Connect timeout**: request chưa đi, retry an toàn hơn.
- **Read timeout**: request có thể đã xử lý, chỉ retry khi có key.

## 2. Gọi ra ngoài thì lưu key thế nào?

Làm **hai pha**, không giữ transaction mở trong lúc chờ HTTP:

```text
1. INSERT key(status=IN_PROGRESS, locked_until=now()+30s)   -- commit
2. Gọi API ngoài, gửi kèm header Idempotency-Key
3. UPDATE status=COMPLETED, response=...                     -- commit
```

- Trùng khi đang `IN_PROGRESS`: trả `409`. Cùng key mà body khác: `422`.
- Process chết giữa bước 2 và 3: lease hết hạn cho lần sau làm tiếp; an toàn vì phía ngoài cũng chống trùng theo key.

## 3. Trạng thái `UNKNOWN` xử lý ra sao?

- Màn hình hiện "đang xử lý", không cho khách bấm trả lại.
- Job định kỳ hỏi trạng thái, chuyển `SUCCESS` hoặc `FAILED`.
- Sau N lần vẫn không rõ thì đưa vào đối soát cuối ngày.

## Câu hỏi nối tiếp

- **Đối tác không hỗ trợ key?** Gửi mã tham chiếu của mình làm id duy nhất bên đó nếu được; không thì chỉ hỏi trạng thái.
- **Mọi thứ trong một DB thì sao?** Claim key, đổi dữ liệu và lưu response trong **cùng một transaction** là đủ.
- **Bẫy:** "Timeout là thất bại, cứ gửi lại." Đó là cách trừ tiền khách hai lần.
