---
title: "Làm sao biết NFR nào quan trọng nhất? Ví điện tử khác mạng xã hội ra sao?"
level: mid
access: pro
order: 30
tags: [nfr, requirements, trade-off]
posts: [phong-van-system-design-quy-trinh-va-yeu-cau]
related: [functional-vs-non-functional-requirements, cap-theorem-in-system-design, design-e-wallet-money-transfer]
---

## Trả lời ngắn

Hỏi "sai cái gì thì đắt nhất": mất tiền, mất dữ liệu, chậm, hay sập. NFR quan trọng nhất là cái mà vi phạm nó gây thiệt hại lớn nhất cho người dùng và doanh nghiệp. Ví điện tử xếp correctness/consistency, durability, bảo mật lên trên availability và latency; mạng xã hội thì ngược lại, availability và latency trên hết, chấp nhận eventual consistency.

## Giải thích sâu

| Thứ tự | Ví điện tử | Mạng xã hội |
|---|---|---|
| 1 | Correctness: không mất, không nhân đôi tiền | Availability: feed luôn mở được |
| 2 | Durability + audit (RPO = 0) | Latency: p99 đọc feed < 200 ms |
| 3 | Bảo mật, chống gian lận | Scalability cho đỉnh viral |
| 4 | Availability | Consistency: like trễ vài giây không sao |
| 5 | Latency | Chi phí lưu trữ |

Thứ tự này dẫn thẳng đến kiến trúc. Ví điện tử: một database quan hệ với transaction ACID, sổ cái double-entry, idempotency key, đồng bộ replication; khi phân vùng mạng thì thà từ chối giao dịch còn hơn ghi sai (CP). Mạng xã hội: cache nhiều tầng, fan-out bất đồng bộ, counter gộp lô, replica đọc có thể trễ (AP).

Cách tìm ra thứ tự trong phỏng vấn: hỏi về hậu quả của từng loại lỗi, quy định pháp lý (dữ liệu tài chính), tỉ lệ đọc/ghi, và người dùng chịu đựng gì. Một hệ thống thường có nhiều phần với NFR khác nhau: trong ví, màn hình lịch sử giao dịch có thể đọc từ replica trễ, nhưng số dư khi chuyển tiền thì không.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý ghi điểm Senior: xếp hạng NFR theo từng luồng, không phải cả hệ thống một thứ tự.
- Nối tiếp: "Nếu database chính của ví chết thì sao?" — failover có RPO 0 cần synchronous replication, đổi lại tăng latency ghi.
- Nói rõ thứ bạn hy sinh: "feed có thể thiếu một bài vài giây, đổi lại không bao giờ trả lỗi".
- **Hiểu lầm thường gặp:** mọi NFR đều "quan trọng nhất". Nếu không dám xếp hạng thì không có cơ sở để ra trade-off.
