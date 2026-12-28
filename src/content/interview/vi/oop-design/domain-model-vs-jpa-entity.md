---
title: "Tách domain model khỏi entity JPA có đáng không?"
level: senior
access: pro_only
order: 730
subtopic: architecture
tier: extended
tags: [architecture, jpa, domain-model]
posts: [kien-truc-layered-hexagonal-clean]
related: [hexagonal-ports-and-adapters, ddd-entity-value-object-aggregate, layered-architecture-entity-dto]
quiz:
  question: "Một service chủ yếu CRUD, ít quy tắc nghiệp vụ. Về việc tách domain model khỏi entity JPA, lựa chọn thực dụng là gì?"
  options:
    - "Dùng chung entity JPA nhưng đóng gói kỹ, không setter tràn lan"
    - "Luôn tách, vì domain không bao giờ được biết tới JPA"
    - "Trả thẳng entity JPA ra API cho đỡ phải mapping"
    - "Bỏ JPA, viết SQL tay cho mọi truy vấn"
  answer: 0
  why: "Tách cho domain sạch nhưng trả giá mapping và mất dirty checking, lazy loading; với đa số service CRUD, dùng chung entity có kỷ luật thực dụng hơn. \"Luôn tách\" bỏ qua chi phí đó."
  wrong:
    - "Tách tốn mapping hai chiều và mất dirty checking; service ít quy tắc thì chẳng có gì nhiều để bảo vệ."
    - "Đây là chuyện khác: trả entity ra API làm lộ schema và dễ dính lỗi lazy loading; API vẫn nên có DTO."
    - "CRUD đơn giản chính là chỗ JPA mạnh nhất; viết SQL tay cho mọi truy vấn chỉ thêm việc."
---

## Trả lời ngắn

Đáng khi nghiệp vụ phức tạp, vì domain không còn phụ thuộc JPA. Service chủ yếu CRUD thì nên dùng chung entity cho đỡ phải viết mapper.

```mermaid
flowchart TD
  S["Dùng chung"] --> E1["Entity JPA<br/>chứa luôn nghiệp vụ"]
  T["Tách riêng"] --> D["Domain object thuần"]
  D -->|"mapper"| E2["Entity JPA"]
  E1 --> DB["Database"]
  E2 --> DB
```

**3 ý phải nói:**

1. Tách thì domain sạch nhưng phải tự map.
2. Tách là mất dirty checking và lazy loading.
3. Dùng chung thì phải đóng gói kỹ.

## 1. Dirty checking: tiện khi dùng chung, mất khi tách

Trong method `@Transactional`, code load một `Order`, gọi `order.markPaid()` rồi kết thúc, không gọi `save`. Hibernate vẫn chạy `UPDATE`, vì nó theo dõi entity và ghi lại phần đã đổi khi commit.

Khi tách, Hibernate không theo dõi `Order` nữa. Bạn phải load `OrderEntity` rồi chép thay đổi từ `Order` sang. Mỗi aggregate cần một mapper hai chiều, và quan hệ lazy cũng không tự load.

Bù lại, domain không còn những thứ JPA đòi hỏi, như constructor rỗng và field không `final`. Test nghiệp vụ chỉ cần `new Order(...)`.

## 2. Service CRUD dùng chung, domain nhiều quy tắc thì tách

Mặc định nên dùng chung, vì service ít quy tắc thì mapper gần như không bảo vệ được gì. Khi quy tắc nhiều lên và ràng buộc của JPA làm khó thiết kế, hãy tách aggregate phức tạp nhất trước.

Dự án dùng jOOQ hay JDBC vốn phải tự map, nên để domain thuần từ đầu.

## 3. Đóng gói entity JPA khi dùng chung

- Bỏ setter công khai, thay bằng method nghiệp vụ như `order.addItem(...)`.
- Để constructor rỗng ở mức `protected`, chỉ dành cho JPA.
- Dùng `@Embeddable` cho value object như `Money`.
- API trả DTO, không trả entity.

## Câu hỏi nối tiếp

- **Bug hay gặp khi dùng chung?** `LazyInitializationException` khi đọc quan hệ lazy sau lúc session đóng, hoặc sửa entity để hiển thị rồi bị ghi xuống DB.
- **Có phương án ở giữa không?** Có, Spring Data JDBC: làm việc theo aggregate, không lazy loading, không dirty checking.
- **Bẫy:** Tách mọi entity chỉ vì clean architecture thì service CRUD phải bảo trì hai bộ class gần giống nhau.
