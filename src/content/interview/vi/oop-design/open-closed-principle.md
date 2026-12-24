---
title: "Open/Closed Principle là gì? Có luôn tốt không, và liên quan gì tới Dependency Inversion?"
level: mid
access: pro
order: 230
subtopic: solid
tags: [solid, ocp, strategy]
posts: [solid-voi-vi-du-java, design-pattern-qua-refactor]
related: [strategy-pattern-spring, dependency-inversion-vs-injection, solid-principles-overview]
quiz:
  question: "Phí ship mới có 2 hãng, xử lý bằng một `switch`. Theo page, khi nào nên refactor sang Strategy?"
  options:
    - "Khi có hãng thứ ba, tức điểm biến thiên đã lộ rõ"
    - "Ngay từ đầu, vì `switch` luôn vi phạm OCP"
    - "Không bao giờ, vì `switch` luôn dễ đọc hơn Strategy"
    - "Khi dùng được kế thừa để override hàm tính phí"
  answer: 0
  why: "Chỉ \"đóng\" ở điểm biến thiên đã thấy: 2 trường hợp thì `switch` là đủ, trường hợp thứ ba mới refactor. OCP đạt bằng DIP + Strategy, không bằng kế thừa."
  wrong:
    - "Hai nhánh ổn định trong một `switch` chưa gây hại gì; tách sớm là đoán trước một thay đổi chưa chắc tới."
    - "Khi số hãng tăng dần, mỗi hãng mới lại phải sửa `switch` đang chạy ổn. Lúc đó Strategy đáng giá."
    - "OCP ở đây đạt bằng interface và Strategy; kế thừa buộc lớp con vào lớp cha và không phải tín hiệu để refactor."
---

## Trả lời ngắn

**OCP**: module **mở để mở rộng, đóng với sửa đổi**: thêm hành vi bằng **class mới**, không sửa code đang chạy ổn. Làm bằng **phụ thuộc interface**, thường qua **Strategy**.

```mermaid
flowchart TD
  S["Code tính phí"] -->|"chỉ biết"| P["FeePolicy interface"]
  A["Policy có sẵn"] -->|"implement"| P
  N["Policy mới:<br/>thêm class, không sửa cũ"] -->|"implement"| P
```

**3 ý phải nói:**

1. Thêm hành vi bằng code mới.
2. Đạt bằng interface và Strategy, không bằng kế thừa.
3. Trường hợp thứ ba mới refactor.

## 1. Nhận ra vi phạm OCP thế nào?

Giống ổ điện cắm thêm thiết bị: cắm vào là chạy, không phải đi lại dây trong tường.
- `switch` theo cùng một "loại" (`paymentType`) **lặp ở nhiều nơi**.
- Thêm loại mới phải **sửa nhiều file** và test lại luồng cũ.

## 2. Sửa trông thế nào?

```java
// Trước: thêm MoMo phải sửa class này
switch (o.method()) { case CARD: ...; case VNPAY: ...; }
// Sau: thêm MoMo = thêm một bean
interface FeePolicy { PaymentMethod method(); BigDecimal fee(Order o); }
@Component class MomoFee implements FeePolicy { ... }
```

Code tính phí chỉ biết `FeePolicy` (Dependency Inversion), nên class mới cắm vào không làm nó đổi.

## 3. Khi nào chấp nhận sửa trực tiếp?

- **Mới 2 trường hợp**: một `switch` dễ đọc hơn; trường hợp thứ ba mới tách Strategy.
- **Code nội bộ** module mình sở hữu: sửa thẳng rẻ hơn dựng plugin.
- **Sealed + switch**: thêm case thì compiler chỉ ra mọi chỗ phải sửa, an toàn.

## Câu hỏi nối tiếp

- **Đóng được với mọi thay đổi không?** Không; chỉ đóng với thay đổi có khả năng xảy ra.
- **Vì sao không dùng kế thừa để mở rộng?** Lớp con dính chặt chi tiết của cha, dễ vỡ.
- **Bẫy:** "OCP là không bao giờ sửa code cũ." Sửa bug và refactor vẫn là sửa; OCP nói về thêm hành vi mới.
