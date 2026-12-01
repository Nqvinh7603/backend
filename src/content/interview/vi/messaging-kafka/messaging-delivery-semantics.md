---
title: "At-most-once, at-least-once và exactly-once nghĩa là gì?"
level: junior
access: free
order: 130
subtopic: messaging-basics
tags: [delivery-semantics, reliability]
posts: [message-broker-va-cach-chon]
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
---

## Trả lời ngắn

**At-most-once** có thể **mất**, **at-least-once** có thể **xử lý lặp**, **exactly-once** là hiệu ứng cuối **như thể** mỗi message được xử lý đúng một lần. Mặc định chọn **at-least-once + consumer idempotent**.

```mermaid
flowchart TD
  M["Nhận message"] --> Q{"Commit lúc nào?"}
  Q -->|"Commit trước"| A["Crash: mất, at-most-once"]
  Q -->|"Xử lý trước"| B["Crash: lặp, at-least-once"]
  Q -->|"Cùng transaction"| C["Exactly-once"]
  B -->|"+ consumer idempotent"| D["Exactly-once hiệu quả"]
```

**3 ý phải nói:**

1. **At-most-once**: commit trước, xử lý sau, crash thì **mất**; **at-least-once**: ngược lại, crash thì **lặp**.
2. **Exactly-once** thật chỉ khi **trạng thái và offset chung một transaction**: Kafka transaction, hoặc lưu offset cùng transaction DB.
3. Mặc định **at-least-once + idempotent**; side effect ra ngoài (email, API thanh toán) dùng **idempotency key**.

## 1. Khác nhau ở đâu?

Mấu chốt là **thứ tự** giữa "xử lý" và "ghi nhận đã xử lý" (commit offset / ack):

| Ngữ nghĩa | Thứ tự | Crash giữa chừng thì |
|---|---|---|
| At-most-once | commit → xử lý | Đã commit mà chưa xử lý: **mất** |
| At-least-once | xử lý → commit | Đã xử lý mà chưa commit: **xử lý lại** |
| Exactly-once | xử lý + commit atomic | Cả hai cùng thành công hoặc cùng không |

## 2. Phía producer có giống vậy không?

Có:

- **Gửi không retry**: có thể mất.
- **Retry khi timeout**: có thể trùng (broker đã ghi nhưng ACK bị mất).
- **Idempotent producer**: broker loại bản trùng do producer retry, theo từng partition, trong một phiên producer.

## 3. Exactly-once thật làm được khi nào?

Khi **trạng thái và offset cùng nằm trong một hệ thống có transaction**:

- **Kafka → Kafka**: Kafka transactions (Kafka Streams `processing.guarantee=exactly_once_v2`).
- **Kafka → DB**: lưu offset trong **cùng transaction DB** với dữ liệu.

Side effect như gửi email, gọi API thanh toán bên ngoài: **không broker nào** đảm bảo exactly-once; cần **idempotency key** ở phía nhận.

## 4. Chọn theo nghiệp vụ thế nào?

| Dữ liệu | Ngữ nghĩa |
|---|---|
| Metric, log | At-most-once chấp nhận được |
| Đơn hàng, thanh toán | At-least-once + idempotent |

## Câu hỏi nối tiếp

- **Kafka có exactly-once không?** Có trong phạm vi Kafka (read-process-write), không cho side effect bên ngoài.
- **Nói "exactly-once delivery" có đúng không?** Nên nói "exactly-once processing": giao qua mạng không đảm bảo được đúng một lần.
- **Bẫy:** "Bật `enable.idempotence=true` là có exactly-once end-to-end." Nó chỉ chống trùng do producer retry, trong từng partition và trong một phiên producer.
