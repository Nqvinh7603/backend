---
title: "Open/Closed Principle là gì? Có luôn tốt không, và liên quan gì tới Dependency Inversion?"
level: mid
access: free
order: 230
subtopic: solid
tags: [solid, ocp, strategy]
posts: [solid-voi-vi-du-java, design-pattern-qua-refactor]
related: [strategy-pattern-spring, dependency-inversion-vs-injection, solid-principles-overview]
---

## Trả lời ngắn

**OCP** (Open/Closed Principle): module nên **mở để mở rộng nhưng đóng với sửa đổi**; thêm hành vi mới bằng cách **thêm code** (một class mới) thay vì sửa code đã chạy ổn. Cách đạt được là **phụ thuộc vào abstraction** (DIP) rồi cắm implementation mới vào, thường qua **Strategy**, không phải qua kế thừa. OCP **không luôn tốt**: chỉ "đóng" ở **điểm biến thiên thực sự đã thấy**; dựng extension point cho mọi thứ là over-engineering.

## 1. Nhận ra vi phạm OCP thế nào?

- `switch`/`if-else` theo cùng một "loại" (`paymentType`, `customerTier`) **lặp ở nhiều nơi**.
- Mỗi lần thêm loại mới phải **sửa nhiều file** và test lại luồng cũ.
- Thêm hằng `enum` mới làm hỏng logic ở **một chỗ không ai nhớ**.

## 2. Sửa trông thế nào?

```java
// Trước: thêm MoMo phải sửa class này
BigDecimal fee(Order o) {
    switch (o.method()) { case CARD: ...; case VNPAY: ...; }
}
// Sau: thêm MoMo = thêm một bean
interface FeePolicy { PaymentMethod method(); BigDecimal fee(Order o); }
@Component class MomoFee implements FeePolicy { ... }
```

## 3. OCP liên quan gì tới DIP?

- **OCP là mục tiêu, DIP là cơ chế**: code cấp cao phụ thuộc `FeePolicy`, nên implementation thêm vào không làm nó thay đổi.
- Thiếu DIP (service tự `new CardFee()`) thì **không thể đóng**.
- **Kế thừa không phải cách tốt**: override lớp cụ thể làm lớp con phụ thuộc chi tiết của cha (fragile base class), dễ vi phạm LSP, chỉ một trục mở rộng. Ưu tiên interface + composition.

## 4. Khi nào chấp nhận sửa trực tiếp?

- **Mới có 2 trường hợp**, chưa rõ trục biến thiên: một `switch` đơn giản dễ đọc hơn. Refactor khi có trường hợp thứ ba.
- **Code nội bộ** của module bạn sở hữu: sửa trực tiếp rẻ hơn dựng plugin.
- **Sealed + switch exhaustive**: thêm case thì compiler chỉ mọi chỗ phải sửa; đối lập với OCP nhưng an toàn.

## Tóm tắt

- OCP: thêm hành vi bằng code mới, không sửa code cũ.
- Đạt bằng DIP + Strategy, không bằng kế thừa.
- Chỉ đóng ở điểm biến thiên đã thấy.
- 2 trường hợp thì `switch`; trường hợp thứ ba mới refactor.

## Câu hỏi nối tiếp

- **Có đóng được với mọi thay đổi?** Không; chọn đóng với loại thay đổi **có khả năng xảy ra** nhất.
- **OCP quan trọng nhất ở đâu?** Ranh giới thư viện/API công khai, nơi bạn không sửa được code của client.
- **Bẫy:** "OCP nghĩa là không bao giờ sửa code cũ." Sửa bug và refactor vẫn là sửa; OCP nói về thêm hành vi mới.
