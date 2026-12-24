---
title: "At-most-once, at-least-once và exactly-once nghĩa là gì?"
level: junior
access: pro
order: 130
subtopic: messaging-basics
tags: [delivery-semantics, reliability]
posts: [message-broker-va-cach-chon, rabbitmq-ack-prefetch-dlx-retry]
related: [kafka-offset-commit-strategies, idempotent-kafka-consumer, kafka-transactions-exactly-once]
quiz:
  question: "Consumer commit offset trước rồi mới xử lý, và process crash giữa lúc xử lý. Đây là ngữ nghĩa nào và hậu quả là gì?"
  options:
    - "At-least-once: message bị xử lý lặp"
    - "At-most-once: message đó bị mất"
    - "Exactly-once: Kafka giao lại đúng một lần"
    - "At-most-once: message bị xử lý lặp"
  answer: 1
  why: "Commit trước rồi xử lý là at-most-once: offset đã qua nên sau crash không ai xử lý lại. Xử lý trước rồi commit mới là at-least-once, crash thì lặp."
  wrong:
    - "At-least-once là xử lý xong mới commit. Ở đây commit trước, nên sau crash message không được giao lại."
    - "Offset đã commit thì Kafka không giao lại. Exactly-once cần transaction hoặc consumer idempotent, không tự có."
    - "Tên đúng, hậu quả sai. At-most-once nghĩa là tối đa một lần, nên message chỉ có thể mất chứ không lặp."
---

## Trả lời ngắn

**At-most-once** có thể **mất**, **at-least-once** có thể **lặp**, **exactly-once** là kết quả cuối **như thể** mỗi message xử lý đúng một lần. Mặc định chọn **at-least-once + consumer idempotent**.

```mermaid
flowchart TD
  A["Commit trước, xử lý sau"] -->|"crash giữa chừng"| M["At-most-once: mất"]
  B["Xử lý trước, commit sau"] -->|"crash giữa chừng"| L["At-least-once: lặp"]
  L --> I["Consumer idempotent"]
  I --> E["Hiệu quả như exactly-once"]
```

**3 ý phải nói:**

1. Thứ tự commit quyết định mất hay lặp.
2. Mặc định at-least-once + idempotent.
3. Exactly-once cần offset chung transaction.

## 1. Khác nhau ở đâu?

Giống gạch tên trong danh sách gọi điện: gạch trước rồi mới gọi, lỡ mất sóng là người đó không bao giờ được gọi (mất). Gọi xong mới gạch, lỡ quên gạch là gọi hai lần (lặp).

| Ngữ nghĩa | Cách làm | Crash thì |
|---|---|---|
| At-most-once | commit rồi xử lý | mất |
| At-least-once | xử lý rồi commit | lặp |
| Exactly-once | trạng thái + offset chung transaction | đúng một hiệu ứng |

## 2. Exactly-once làm được khi nào?

- **Kafka transaction**: đọc, xử lý, ghi trọn trong Kafka.
- Lưu **offset cùng transaction DB** với kết quả, khởi động thì đọc offset từ DB.

## 3. Side effect bên ngoài thì sao?

Email, API thanh toán không nằm trong transaction nào của bạn: gửi kèm **idempotency key** để bên kia tự chống trùng.

## Câu hỏi nối tiếp

- **Kafka có exactly-once không?** Có trong phạm vi Kafka, không cho side effect bên ngoài.
- **Nói "exactly-once delivery" có đúng không?** Nên nói "exactly-once processing": giao qua mạng không thể đảm bảo đúng một lần.
- **Bẫy:** "Bật `enable.idempotence=true` là có exactly-once từ đầu tới cuối." Nó chỉ chống trùng do producer retry.
