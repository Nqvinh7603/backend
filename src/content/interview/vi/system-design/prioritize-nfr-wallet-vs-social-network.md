---
title: "Làm sao biết NFR nào quan trọng nhất? Ví điện tử khác mạng xã hội ra sao?"
level: mid
access: pro
order: 130
subtopic: approach
tier: extended
tags: [nfr, requirements, trade-off]
posts: [phong-van-system-design-quy-trinh-va-yeu-cau]
related: [functional-vs-non-functional-requirements, cap-theorem-in-system-design, design-e-wallet-money-transfer]
quiz:
  question: "Phỏng vấn thiết kế ví điện tử. NFR nào xếp trên cùng?"
  options:
    - "Latency thấp nhất có thể, kể cả phải đọc số dư từ cache"
    - "Availability trên hết, chấp nhận eventual consistency như mạng xã hội"
    - "Chi phí hạ tầng thấp nhất, vì ví có ít request"
    - "Correctness và durability: thà từ chối còn hơn ghi sai"
  answer: 3
  why: "Hỏi sai cái gì thì đắt nhất: với ví, ghi sai hay mất một giao dịch là mất tiền thật. Availability trên hết là thứ tự của mạng xã hội, nơi feed cũ vài giây không gây hại."
  wrong:
    - "Số dư đọc từ cache có thể cũ, dẫn tới cho tiêu quá số tiền thật có. Ví chấp nhận chậm hơn để đúng."
    - "Mạng xã hội chịu được feed cũ vài giây. Với ví, số dư lệch giữa các node là tiêu hai lần cùng một khoản."
    - "Chi phí luôn là ràng buộc, nhưng một giao dịch ghi sai đắt hơn nhiều so với tiền hạ tầng."
---

## Trả lời ngắn

Hỏi **"sai cái gì thì đắt nhất"**. **Ví điện tử**: correctness, durability trên availability; **mạng xã hội**: **availability và latency trên hết**.

```mermaid
flowchart TD
  Q{"Sai cái gì<br/>đắt nhất?"} -->|"mất, nhân đôi tiền"| W["Ví: correctness,<br/>durability trước"]
  Q -->|"feed không mở được"| S["Mạng xã hội:<br/>availability, latency"]
  W --> CP["CP: thà từ chối<br/>còn hơn ghi sai"]
  S --> AP["AP: eventual consistency"]
```




**3 ý phải nói:**

1. Hỏi hậu quả của từng loại lỗi.
2. Ví: thà từ chối còn hơn ghi sai.
3. Xếp hạng theo từng luồng.

## 1. Thứ tự NFR của hai hệ thống?

Giống ngân hàng và quán cà phê: ngân hàng thà đóng cửa còn hơn đếm sai tiền, quán cà phê thà pha hơi chậm còn hơn đóng cửa.

| Thứ tự | Ví điện tử | Mạng xã hội |
|---|---|---|
| 1 | Correctness: không mất, không nhân đôi tiền | Availability: feed luôn mở |
| 2 | Durability + audit | Latency: p99 < 200 ms |
| 3 | Bảo mật | Scalability cho bài viral |
| 4 | Availability | Consistency: like trễ vài giây |

## 2. Thứ tự đó dẫn tới kiến trúc gì?

- **Ví**: transaction ACID, sổ cái double-entry, replication đồng bộ; khi mạng đứt thì **thà từ chối** (CP).
- **Mạng xã hội**: cache nhiều tầng, fan-out bất đồng bộ, replica trễ được (AP).

## 3. Một hệ thống có một thứ tự duy nhất?

Không: **xếp theo từng luồng**. Trong ví, lịch sử giao dịch đọc từ replica trễ được; số dư khi chuyển tiền thì không.

## Câu hỏi nối tiếp

- **DB chính của ví chết?** Failover không mất dữ liệu cần replication đồng bộ, đổi lại ghi chậm hơn.
- **Nói trade-off cụ thể?** "Feed có thể thiếu một bài vài giây, đổi lại không bao giờ lỗi."
- **Bẫy:** "Mọi NFR đều quan trọng nhất." Không xếp hạng thì không có cơ sở chọn trade-off.
