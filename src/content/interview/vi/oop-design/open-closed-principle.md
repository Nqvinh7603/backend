---
title: "Open/Closed Principle là gì? Có luôn tốt không, và liên quan gì tới Dependency Inversion?"
level: mid
access: free
order: 120
tags: [solid, ocp, strategy]
posts: [solid-voi-vi-du-java, design-pattern-qua-refactor]
related: [strategy-pattern-spring, dependency-inversion-vs-injection, solid-principles-overview]
---

## Trả lời ngắn

OCP: module nên mở để mở rộng nhưng đóng với sửa đổi — thêm hành vi mới bằng cách thêm code (một class mới) thay vì sửa code đã chạy ổn. Cách đạt được là phụ thuộc vào một abstraction (DIP) rồi cắm implementation mới vào, thường qua Strategy, không phải qua kế thừa. OCP không luôn tốt: chỉ "đóng" ở những điểm biến thiên thực sự đã thấy; dựng extension point cho mọi thứ là over-engineering.

## Giải thích sâu

### Nhận ra vi phạm
- `switch`/`if-else` theo cùng một "loại" (`paymentType`, `customerTier`) lặp lại ở nhiều nơi.
- Mỗi lần thêm loại mới phải sửa nhiều file và test lại luồng cũ.
- Thêm `enum` mới làm hỏng logic ở một chỗ không ai nhớ.

```java
// Trước: thêm MoMo phải sửa class này
BigDecimal fee(Order o) {
    switch (o.method()) { case CARD: ...; case VNPAY: ...; }
}
// Sau: thêm MoMo = thêm một bean
interface FeePolicy { PaymentMethod method(); BigDecimal fee(Order o); }
@Component class MomoFee implements FeePolicy { ... }
```

### OCP và DIP
OCP là mục tiêu, DIP là cơ chế: code cấp cao phụ thuộc `FeePolicy` (abstraction), nên các implementation thêm vào không làm thay đổi nó. Thiếu DIP (service tự `new CardFee()`) thì không thể đóng.

### Vì sao kế thừa không phải cách tốt để đạt OCP
Override lớp cụ thể để "mở rộng" làm lớp con phụ thuộc chi tiết implementation (fragile base class), dễ vi phạm LSP và chỉ có một trục mở rộng. Ưu tiên interface + composition.

### Khi nào chấp nhận sửa
- Mới có 2 trường hợp, chưa rõ trục biến thiên: một `switch` đơn giản dễ đọc hơn. Refactor khi có trường hợp thứ ba.
- Code nội bộ của một module, chính bạn sở hữu: sửa trực tiếp rẻ hơn dựng plugin.

## Mẹo trả lời / Câu hỏi nối tiếp

- Không ai đóng được với mọi loại thay đổi; bạn chọn đóng với loại thay đổi *có khả năng xảy ra* nhất.
- Với sealed + switch exhaustive, thêm case mới thì compiler chỉ ra mọi chỗ phải sửa — một trade-off đối lập với OCP nhưng an toàn.
- Senior: OCP quan trọng nhất ở ranh giới thư viện/API công khai, nơi bạn không sửa được code của client.
- **Hiểu lầm thường gặp:** "OCP nghĩa là không bao giờ sửa code cũ". Sửa bug và refactor vẫn là sửa; OCP nói về thêm hành vi mới.
