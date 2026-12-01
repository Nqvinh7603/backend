---
title: "Trade-off là gì và bạn phân tích trade-off như một senior thế nào?"
level: mid
access: pro
order: 140
subtopic: approach
tags: [trade-off, decision-making]
posts: [phan-tich-trade-off-nhu-senior, giai-quyet-van-de-va-trade-off]
related: [defend-design-trade-offs-in-interview, handling-technical-disagreement, blameless-postmortem-action-items]
quiz:
  question: "Hai phương án đều đạt yêu cầu: một dùng PostgreSQL quen thuộc, một ghép 3 công nghệ mới. Senior thường chọn thế nào?"
  options:
    - "Chọn công nghệ mới vì chắc chắn sẽ scale tốt hơn về sau"
    - "Chọn phương án nhiều tính năng nhất để dự phòng mọi trường hợp"
    - "Không chọn, chỉ nói mỗi phương án đều có ưu nhược điểm"
    - "Chọn phương án đủ tốt, đơn giản nhất, ghi ADR kèm tín hiệu xem lại"
  answer: 3
  why: "Khi cả hai đều đạt yêu cầu, phương án đơn giản rẻ hơn để vận hành và dễ đảo ngược hơn. Chỉ nói mỗi bên có ưu nhược mà không chốt là né quyết định, không phải phân tích trade-off."
---

## Trả lời ngắn

**Trade-off** là cải thiện một thuộc tính làm xấu thuộc tính khác: cache giảm latency nhưng tăng rủi ro dữ liệu cũ. Senior so phương án **bằng số theo ngữ cảnh**, chọn **đủ tốt và đơn giản nhất**, ghi lý do, và khi được thì **xoá mâu thuẫn** thay vì thoả hiệp.

```mermaid
flowchart TD
  G["Mục tiêu, ràng buộc"] --> O["2–3 phương án"]
  O --> C["So bằng tiêu chí<br/>có trọng số, số liệu"]
  C --> P["Chọn đủ tốt,<br/>đơn giản nhất"]
  P --> A["Ghi ADR,<br/>tín hiệu xem lại"]
```

**3 ý phải nói:**

1. Luôn nói **"trong ngữ cảnh này"**: so 2–3 phương án theo **tiêu chí có trọng số**, gồm cả **khả năng đảo ngược**.
2. Chọn phương án **đủ tốt, đơn giản nhất** (boring technology), ghi **ADR** và tín hiệu để xem lại quyết định.
3. Khi được, **đổi thiết kế để mâu thuẫn biến mất**: CQRS tách đường ghi và đọc, functional core, imperative shell.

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

## Câu hỏi nối tiếp

- **Kể một trade-off bạn đã giải được?** Chuẩn bị ví dụ thật có số trước/sau.
- **Tín hiệu senior là gì?** Nêu chi phí đảo ngược quyết định và điều kiện khiến bạn đổi ý.
- **Bẫy:** "Liệt kê ưu nhược là phân tích trade-off." Phải gắn với yêu cầu cụ thể và kết luận chọn gì, hy sinh gì.

::::deep[Functional core, imperative shell trong một service Spring]
Lõi là các hàm thuần nhận dữ liệu, trả quyết định: `TransferDecision decide(Account from, Account to, Money amount)` trả "được chuyển" hay "thiếu số dư", không gọi DB hay mạng. Vỏ là service `@Transactional` đọc tài khoản, gọi lõi, ghi kết quả, phát sự kiện. Lõi test bằng unit test cực nhanh với mọi edge case; vỏ chỉ cần vài integration test. Mâu thuẫn "dễ test" và "có I/O" biến mất vì hai thứ nằm ở hai chỗ khác nhau.
::::
