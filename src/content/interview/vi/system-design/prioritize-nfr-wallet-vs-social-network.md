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

Hỏi loại lỗi nào gây thiệt hại lớn nhất. Ví điện tử đặt correctness và durability trên availability, vì sai là mất tiền. Mạng xã hội đặt availability và latency lên đầu.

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

## 1. Xếp hạng NFR theo hậu quả của lỗi

Lệnh chuyển 500.000 đồng bị timeout, app gửi lại, và ví trừ tiền hai lần. Người dùng mất tiền thật. Cũng timeout đó ở mạng xã hội thì họ chỉ cần tải lại feed.

Vì vậy ví xếp correctness đầu tiên, rồi durability kèm audit, bảo mật, cuối cùng là availability. Mạng xã hội cần feed luôn mở được, kế đến là latency (ví dụ p99 < 200 ms) và chịu được bài viral. Consistency đứng cuối, vì số like trễ vài giây không gây hại.

## 2. Ví chọn CP, mạng xã hội chọn AP

Ví dùng transaction ACID, sổ cái double-entry và replication đồng bộ. Khi mạng giữa các node đứt, phía không chắc dữ liệu còn mới sẽ từ chối giao dịch.

Mạng xã hội dùng cache nhiều tầng, fan-out bất đồng bộ và replica có thể trễ. Mạng đứt thì vẫn trả feed đang có.

## 3. Trong một ví, mỗi luồng có thứ tự riêng

Lịch sử giao dịch đọc từ replica trễ một giây cũng được, nên ở đó availability đứng trên. Lúc chuyển tiền thì phải đọc và khoá số dư ở primary, vì số dư cũ cho phép tiêu quá số tiền có.

## Câu hỏi nối tiếp

- **DB chính của ví chết?** Failover không mất giao dịch cần replication đồng bộ, đổi lại ghi chậm hơn.
- **Nói trade-off cụ thể thế nào?** "Feed có thể thiếu bài vài giây, đổi lại vẫn mở được khi một replica chết."
- **Bẫy:** Coi mọi NFR quan trọng như nhau thì khi mạng đứt, bạn không biết nên từ chối giao dịch hay trả dữ liệu cũ.
