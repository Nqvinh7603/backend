---
title: "Trade-off là gì và bạn phân tích trade-off như một senior thế nào?"
level: mid
access: pro
order: 140
subtopic: approach
tags: [trade-off, decision-making]
posts: [phan-tich-trade-off-nhu-senior, giai-quyet-van-de-va-trade-off]
related: [defend-design-trade-offs-in-interview, handling-technical-disagreement, blameless-postmortem-action-items]
---

## Trả lời ngắn

**Trade-off** là khi cải thiện một thuộc tính làm xấu thuộc tính khác: cache giảm latency nhưng tăng rủi ro dữ liệu cũ. Senior **nêu tiêu chí theo ngữ cảnh**, so phương án **bằng số**, chọn phương án **đủ tốt và đơn giản nhất**, ghi lại lý do, và khi được thì **thiết kế để xoá mâu thuẫn** thay vì thoả hiệp.

## 1. Có những loại trade-off nào?

- **Dimensional** (theo chiều): cùng một phương án, kéo núm này núm kia đổi. Batch lớn tăng throughput, tăng latency; TTL dài tăng hit rate, tăng độ cũ.
- **Alternative** (chọn phương án): chọn giữa các lựa chọn rời rạc: Kafka hay RabbitMQ, SQL hay NoSQL, monolith hay microservices. So bằng **bảng tiêu chí có trọng số**.

## 2. Quy trình phân tích gọn?

1. Xác định **mục tiêu và ràng buộc**.
2. Liệt kê **2–3 phương án**.
3. So theo tiêu chí: correctness, latency, chi phí vận hành, độ quen của team, **khả năng đảo ngược**.
4. Chọn và ghi **ADR**.
5. Định nghĩa **tín hiệu để xem lại** quyết định.

## 3. Xoá mâu thuẫn thay vì thoả hiệp?

| Mâu thuẫn | Cách xoá |
|---|---|
| Vừa ghi nhanh vừa đọc nhanh | Tách đường ghi và đọc: CQRS, outbox + read model |
| Logic dễ test mà vẫn có I/O | **Functional core, imperative shell**: lõi thuần không I/O, vỏ ngoài lo DB và mạng |

TRIZ gọi hướng này là tiến tới **"ideality"**: lợi ích tối đa, chi phí và tác hại tối thiểu.

## 4. "Boring technology" là gì?

- Chọn công nghệ quen (Postgres, Redis, Kafka) vì **rủi ro đã biết**, có tài liệu, có người vận hành.
- Mỗi công nghệ mới tốn một **"innovation token"**: chỉ dùng ở nơi tạo lợi thế thật.

## Tóm tắt

- Trade-off: được cái này, mất cái kia; luôn "trong ngữ cảnh này".
- So bằng tiêu chí có trọng số và số liệu.
- Chọn phương án đủ tốt, đơn giản nhất; ghi ADR và điều kiện xem lại.
- Khi được, đổi thiết kế để mâu thuẫn biến mất.

## Câu hỏi nối tiếp

- **Kể một trade-off bạn đã giải được?** Chuẩn bị ví dụ thật có số trước/sau.
- **Tín hiệu senior là gì?** Nêu chi phí đảo ngược quyết định và điều kiện khiến bạn đổi ý.
- **Bẫy:** "Liệt kê ưu nhược là phân tích trade-off." Phải gắn với yêu cầu cụ thể và kết luận chọn gì, hy sinh gì.

::::deep[Functional core, imperative shell trong một service Spring]
Lõi là các hàm thuần nhận dữ liệu, trả quyết định: `TransferDecision decide(Account from, Account to, Money amount)` trả "được chuyển" hay "thiếu số dư", không gọi DB hay mạng. Vỏ là service `@Transactional` đọc tài khoản, gọi lõi, ghi kết quả, phát sự kiện. Lõi test bằng unit test cực nhanh với mọi edge case; vỏ chỉ cần vài integration test. Mâu thuẫn "dễ test" và "có I/O" biến mất vì hai thứ nằm ở hai chỗ khác nhau.
::::
