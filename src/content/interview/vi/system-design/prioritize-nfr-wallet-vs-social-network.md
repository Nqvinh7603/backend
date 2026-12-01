---
title: "Làm sao biết NFR nào quan trọng nhất? Ví điện tử khác mạng xã hội ra sao?"
level: mid
access: pro
order: 130
subtopic: approach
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
---

## Trả lời ngắn

Hỏi **"sai cái gì thì đắt nhất"**: NFR số một là cái mà vi phạm gây **thiệt hại lớn nhất**. **Ví điện tử**: correctness, durability, bảo mật trên availability; **mạng xã hội**: **availability và latency trên hết**, chấp nhận eventual consistency.

```mermaid
flowchart TD
  Q{"Sai cái gì<br/>đắt nhất?"} -->|"mất, nhân đôi tiền"| W["Ví: correctness,<br/>durability trước"]
  Q -->|"feed không mở được"| S["Mạng xã hội:<br/>availability, latency"]
  W --> CP["CP: thà từ chối<br/>còn hơn ghi sai"]
  S --> AP["AP: eventual consistency"]
```

**3 ý phải nói:**

1. Tìm thứ tự bằng cách hỏi **hậu quả** của từng loại lỗi, **quy định pháp lý**, tỉ lệ đọc/ghi.
2. Ví: **ACID, double-entry, replication đồng bộ**; khi phân vùng mạng **thà từ chối còn hơn ghi sai** (CP).
3. Mạng xã hội: cache nhiều tầng, fan-out bất đồng bộ (AP); **xếp hạng theo từng luồng** và nói rõ mình hy sinh gì.

## 1. Thứ tự NFR của hai hệ thống?

| Thứ tự | Ví điện tử | Mạng xã hội |
|---|---|---|
| 1 | Correctness: không mất, không nhân đôi tiền | Availability: feed luôn mở được |
| 2 | Durability + audit (RPO = 0) | Latency: p99 đọc feed < 200 ms |
| 3 | Bảo mật, chống gian lận | Scalability cho đỉnh viral |
| 4 | Availability | Consistency: like trễ vài giây không sao |
| 5 | Latency | Chi phí lưu trữ |

## 2. Thứ tự đó dẫn tới kiến trúc gì?

- **Ví điện tử**: DB quan hệ với transaction ACID, sổ cái double-entry, idempotency key, replication đồng bộ; khi phân vùng mạng thì **thà từ chối còn hơn ghi sai** (CP).
- **Mạng xã hội**: cache nhiều tầng, fan-out bất đồng bộ, counter gộp lô, replica đọc có thể trễ (AP).

## 3. Tìm ra thứ tự trong phỏng vấn thế nào?

- Hỏi **hậu quả** của từng loại lỗi.
- **Quy định pháp lý** (dữ liệu tài chính).
- **Tỉ lệ đọc/ghi**, người dùng chịu đựng được gì.

## 4. Một hệ thống có một thứ tự duy nhất không?

- Không: **xếp hạng theo từng luồng**.
- Trong ví: lịch sử giao dịch đọc từ **replica trễ** được; số dư khi chuyển tiền thì **không**.

## Câu hỏi nối tiếp

- **DB chính của ví chết thì sao?** Failover RPO 0 cần replication đồng bộ, đổi lại latency ghi tăng.
- **Nói trade-off cụ thể thế nào?** "Feed có thể thiếu một bài vài giây, đổi lại không bao giờ trả lỗi."
- **Bẫy:** "Mọi NFR đều quan trọng nhất." Không dám xếp hạng thì không có cơ sở để ra trade-off.

::::deep[Vì sao RPO 0 làm ghi chậm hơn]
RPO 0 nghĩa là failover không được mất giao dịch nào đã báo thành công. Muốn vậy, primary phải chờ ít nhất một replica xác nhận đã ghi (replication đồng bộ, ví dụ `synchronous_commit` trong PostgreSQL) trước khi trả lời client. Mỗi lần commit cộng thêm một round-trip mạng: vài ms trong cùng AZ, hàng chục ms nếu khác region. Mạng xã hội thường chọn replication bất đồng bộ và chấp nhận mất vài giây dữ liệu khi failover.
::::
