---
title: "Trade-off là gì và bạn phân tích trade-off như một senior thế nào?"
level: mid
access: pro
order: 140
subtopic: approach
tier: extended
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
  wrong:
    - "Không có gì chắc chắn scale tốt hơn. Ba công nghệ mới là ba thứ phải học và vận hành, trong khi yêu cầu hiện tại đã đạt."
    - "Tính năng chưa cần vẫn phải trả giá vận hành và độ phức tạp ngay từ hôm nay."
    - "Nêu ưu nhược mới là nửa việc. Senior phải chốt một phương án và nói rõ vì sao."
---

## Trả lời ngắn

**Trade-off**: tốt lên chỗ này thì xấu đi chỗ khác, như cache nhanh nhưng dữ liệu có thể cũ. Senior so **bằng số**, chọn **đủ tốt, đơn giản nhất**.

```mermaid
flowchart TD
  G["Mục tiêu, ràng buộc"] --> O["2–3 phương án"]
  O --> C["So bằng tiêu chí<br/>có trọng số, số liệu"]
  C --> P["Chọn đủ tốt,<br/>đơn giản nhất"]
  P --> A["Ghi ADR,<br/>tín hiệu xem lại"]
```




**3 ý phải nói:**

1. So 2–3 phương án có trọng số.
2. Chọn đơn giản nhất, ghi ADR.
3. Đặt tín hiệu xem lại.

## 1. Quy trình phân tích gọn?

Giống chọn nhà thuê: so giá, khoảng cách, độ ồn theo nhu cầu của mình, không có căn "tốt nhất" cho mọi người.

1. Xác định **mục tiêu và ràng buộc**.
2. Liệt kê **2–3 phương án**.
3. So theo tiêu chí: đúng, latency, chi phí vận hành, độ quen của team, **dễ đảo ngược**.
4. Chọn, ghi **ADR** (tài liệu ngắn ghi quyết định và lý do).
5. Định nghĩa **tín hiệu để xem lại**.

## 2. "Boring technology" là gì?

Chọn công nghệ quen (Postgres, Redis, Kafka) vì **rủi ro đã biết**, có người vận hành. Hai phương án cùng đạt yêu cầu thì cái đơn giản **rẻ hơn để vận hành** và dễ đảo ngược.

## 3. Xoá mâu thuẫn thay vì thoả hiệp?

Khi được, đổi thiết kế để mâu thuẫn biến mất: vừa ghi nhanh vừa đọc nhanh thì **tách đường ghi và đọc** (CQRS).

## Câu hỏi nối tiếp

- **Tín hiệu senior là gì?** Nêu chi phí đảo ngược và điều kiện khiến mình đổi ý.
- **Kể một trade-off đã giải?** Chuẩn bị ví dụ thật có số trước/sau.
- **Bẫy:** "Liệt kê ưu nhược là phân tích trade-off." Phải kết luận chọn gì, hy sinh gì.
