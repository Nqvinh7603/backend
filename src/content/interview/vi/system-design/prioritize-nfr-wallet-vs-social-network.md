---
title: "Làm sao biết NFR nào quan trọng nhất? Ví điện tử khác mạng xã hội ra sao?"
level: mid
access: pro
order: 130
subtopic: approach
tags: [nfr, requirements, trade-off]
posts: [phong-van-system-design-quy-trinh-va-yeu-cau]
related: [functional-vs-non-functional-requirements, cap-theorem-in-system-design, design-e-wallet-money-transfer]
---

## Trả lời ngắn

Hỏi **"sai cái gì thì đắt nhất"**: mất tiền, mất dữ liệu, chậm, hay sập. NFR quan trọng nhất là cái mà vi phạm gây **thiệt hại lớn nhất**. **Ví điện tử**: correctness, durability, bảo mật trên availability và latency. **Mạng xã hội**: ngược lại, **availability và latency trên hết**, chấp nhận eventual consistency.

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

## Tóm tắt

- NFR số một là cái mà sai thì đắt nhất.
- Ví: correctness và durability trên hết (CP).
- Mạng xã hội: availability và latency trên hết (AP).
- Xếp hạng theo luồng, nói rõ mình hy sinh gì.

## Câu hỏi nối tiếp

- **DB chính của ví chết thì sao?** Failover RPO 0 cần replication đồng bộ, đổi lại latency ghi tăng.
- **Nói trade-off cụ thể thế nào?** "Feed có thể thiếu một bài vài giây, đổi lại không bao giờ trả lỗi."
- **Bẫy:** "Mọi NFR đều quan trọng nhất." Không dám xếp hạng thì không có cơ sở để ra trade-off.

::::deep[Vì sao RPO 0 làm ghi chậm hơn]
RPO 0 nghĩa là failover không được mất giao dịch nào đã báo thành công. Muốn vậy, primary phải chờ ít nhất một replica xác nhận đã ghi (replication đồng bộ, ví dụ `synchronous_commit` trong PostgreSQL) trước khi trả lời client. Mỗi lần commit cộng thêm một round-trip mạng: vài ms trong cùng AZ, hàng chục ms nếu khác region. Mạng xã hội thường chọn replication bất đồng bộ và chấp nhận mất vài giây dữ liệu khi failover.
::::
