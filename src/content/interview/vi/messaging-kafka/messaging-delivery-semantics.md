---
title: "At-most-once, at-least-once và exactly-once nghĩa là gì?"
level: junior
access: free
order: 30
tags: [delivery-semantics, reliability]
posts: [message-broker-va-cach-chon]
related: [kafka-offset-commit-strategies, idempotent-kafka-consumer, kafka-transactions-exactly-once]
---

## Trả lời ngắn

At-most-once: message được xử lý tối đa một lần, có thể mất (commit trước, xử lý sau). At-least-once: không mất nhưng có thể xử lý lặp (xử lý trước, commit sau). Exactly-once: hiệu ứng cuối cùng như thể mỗi message được xử lý đúng một lần. Trong thực tế, mặc định nên chọn at-least-once kèm consumer idempotent, đó là cách đạt "exactly-once hiệu quả".

## Giải thích sâu

Điểm mấu chốt là thứ tự giữa "xử lý" và "ghi nhận đã xử lý" (commit offset / ack):

| Ngữ nghĩa | Thứ tự | Crash giữa chừng thì |
|---|---|---|
| At-most-once | commit → xử lý | Message đã commit nhưng chưa xử lý: mất |
| At-least-once | xử lý → commit | Đã xử lý nhưng chưa commit: xử lý lại |
| Exactly-once | xử lý + commit atomic | Cả hai cùng thành công hoặc cùng không |

Phía producer cũng có câu chuyện tương tự: gửi không retry (có thể mất), retry khi timeout (có thể trùng vì broker đã ghi nhưng ACK bị mất), hoặc idempotent producer để broker tự loại bản trùng.

Exactly-once thật sự chỉ khả thi khi trạng thái và offset cùng nằm trong một hệ thống có transaction: Kafka transactions cho luồng Kafka → Kafka (Kafka Streams `processing.guarantee=exactly_once_v2`), hoặc lưu offset vào cùng transaction DB với dữ liệu. Khi side effect là gửi email, gọi API thanh toán bên ngoài, không broker nào đảm bảo exactly-once; bạn cần idempotency key ở phía nhận.

Chọn theo nghiệp vụ: metric/log có thể chấp nhận at-most-once; đơn hàng, thanh toán thì at-least-once + idempotent.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: Kafka có exactly-once không? Có trong phạm vi Kafka (read-process-write), không cho side effect bên ngoài.
- Ý Senior: nói "exactly-once processing" thay vì "exactly-once delivery"; giao hàng qua mạng không đảm bảo được đúng một lần.
- **Hiểu lầm thường gặp:** bật `enable.idempotence=true` là có exactly-once end-to-end. Nó chỉ chống trùng khi producer ghi vào một partition.
