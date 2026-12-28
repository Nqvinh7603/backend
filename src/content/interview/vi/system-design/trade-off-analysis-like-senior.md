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

Trade-off là được chỗ này, mất chỗ khác: cache đọc nhanh nhưng dữ liệu có thể cũ. Phân tích là so bằng số rồi chốt một phương án.

```mermaid
flowchart TD
  G["Mục tiêu, ràng buộc"] --> O["2–3 phương án"]
  O --> C["So bằng tiêu chí<br/>có trọng số, số liệu"]
  C --> P["Chọn đủ tốt,<br/>đơn giản nhất"]
  P --> A["Ghi ADR,<br/>tín hiệu xem lại"]
```

**3 ý phải nói:**

1. So 2–3 phương án theo tiêu chí có trọng số.
2. Chọn cái đơn giản nhất đạt yêu cầu, ghi ADR.
3. Đặt tín hiệu xem lại.

## 1. So ba phương án tăng tốc trang sản phẩm

Giả sử trang sản phẩm phải trả về dưới 200 ms và giá không được cũ quá một phút. Ghi hai điều kiện đó trước. Có ba phương án: thêm index, đặt Redis với TTL 60 giây, hoặc tách bảng đọc riêng. Các bước tiếp theo:

1. Chọn tiêu chí và trọng số: đúng dữ liệu, latency, chi phí vận hành, độ quen của team, độ dễ đảo ngược.
2. Đo thử từng phương án.
3. Chốt một cái, viết ADR (tài liệu ngắn ghi quyết định và lý do).
4. Ghi tín hiệu xem lại, ví dụ p95 vượt 200 ms suốt một tuần.

Thêm index đã đủ dưới 200 ms thì chưa cần Redis.

## 2. "Boring technology": ưu tiên công nghệ team đã vận hành

PostgreSQL, Redis, Kafka có rủi ro đã biết và có người vận hành được. Khi hai phương án cùng đạt yêu cầu, cái đơn giản hơn vận hành rẻ hơn và dễ đảo ngược hơn.

## 3. CQRS tách đường ghi khỏi đường đọc

Bảng nhiều index đọc nhanh nhưng ghi chậm. CQRS giữ bảng ghi gọn và dựng bảng khác để đọc, nên được cả hai. Đổi lại, bảng đọc có thể trễ và phải vận hành thêm luồng đồng bộ.

## Câu hỏi nối tiếp

- **Tín hiệu senior là gì?** Nói được chi phí đảo ngược và điều kiện khiến mình đổi ý.
- **Kể một trade-off bạn đã giải?** Chuẩn bị ví dụ thật, có số trước và sau.
- **Bẫy:** Liệt kê ưu nhược rồi dừng thì chưa ai biết bạn chọn gì và chấp nhận mất gì.
