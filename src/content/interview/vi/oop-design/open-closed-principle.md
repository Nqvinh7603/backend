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
  question: "Phí ship mới có 2 hãng, xử lý bằng một `switch`. Khi nào nên refactor sang Strategy?"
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

Thêm hành vi bằng class mới, không sửa code đang chạy ổn. Muốn vậy thì code phụ thuộc vào interface, thường là qua Strategy.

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

## 1. `switch` lặp ở nhiều nơi vi phạm OCP

Cùng một `switch` theo `paymentType` nằm ở chỗ tính phí, chỗ hoàn tiền và chỗ làm báo cáo. Thêm MoMo thì phải tìm ra đủ cả ba, sót chỗ hoàn tiền thì khách trả bằng MoMo không được hoàn. Luồng thẻ và VNPay không đổi gì cũng phải test lại, vì code của chúng nằm chung file vừa sửa.

`switch` lặp lại ở nhiều nơi như vậy là lúc nên tách.

## 2. Áp dụng OCP bằng Strategy và Dependency Inversion

```java
// Trước: thêm MoMo phải sửa class này
switch (o.method()) { case CARD: ...; case VNPAY: ...; }
// Sau: thêm MoMo = thêm một bean
interface FeePolicy { PaymentMethod method(); BigDecimal fee(Order o); }
@Component class MomoFee implements FeePolicy { ... }
```

Code tính phí nhận `List<FeePolicy>` từ Spring rồi tìm policy theo `method()`. Nó chỉ phụ thuộc vào interface, đó cũng là điều Dependency Inversion yêu cầu, nên `MomoFee` thêm vào mà nó không phải đổi dòng nào.

## 3. Khi nào chưa cần áp dụng OCP

Mới có hai trường hợp thì để `switch`, đọc một chỗ là hiểu. Tới trường hợp thứ ba, bạn đã thấy rõ phần nào hay thay đổi, lúc đó tách Strategy mới đúng chỗ. Code nội bộ của module mình giữ thì sửa thẳng cũng rẻ hơn dựng cơ chế plugin.

`sealed` interface đi với `switch` là một lựa chọn an toàn khác. Miễn là không viết `default`, thêm một kiểu con thì compiler báo lỗi ở mọi `switch` chưa xử lý nó.

## Câu hỏi nối tiếp

- **Đóng được với mọi thay đổi không?** Không; chỉ đóng với thay đổi có khả năng xảy ra.
- **Vì sao không dùng kế thừa để mở rộng?** Lớp con dính chặt chi tiết của cha, dễ vỡ.
- **Bẫy:** Hiểu OCP thành cấm sửa code cũ thì bug cũng không dám sửa. Nguyên tắc này chỉ nói về lúc thêm hành vi mới.
