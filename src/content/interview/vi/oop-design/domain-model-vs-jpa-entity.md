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

**Tuỳ độ phức tạp nghiệp vụ.** Tách khỏi entity JPA cho domain sạch nhưng **tốn mapping**; với **service CRUD**, **dùng chung entity có kỷ luật** thực dụng hơn.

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
3. Dùng chung thì đóng gói kỹ.

## 1. Đánh đổi của hai cách?

Giống mặc đồng phục công ty đi chơi: tiện, nhưng mang theo cả quy định của công ty.

| | Dùng chung entity | Tách riêng |
|---|---|---|
| Domain | dính JPA: constructor rỗng, field không `final`, lazy load ẩn | thuần Java, test không cần JPA |
| Chi phí | thấp | mapper hai chiều cho mỗi aggregate |
| Mất gì | độ sạch | dirty checking (tự ghi khi entity đổi), lazy loading |

## 2. Chọn theo tiêu chí nào?

- **CRUD, quy tắc đơn giản**: dùng chung entity JPA.
- **Domain phức tạp, nhiều quy tắc, đội lớn**: tách, có thể tách dần aggregate phức tạp nhất trước.
- **Không dùng JPA** (jOOQ, JDBC): domain thuần là tự nhiên.

## 3. Dùng chung mà vẫn gọn thế nào?

- Không setter công khai; method nghiệp vụ như `order.addItem(...)` giữ quy tắc.
- Constructor rỗng để `protected` cho JPA; value object dùng `@Embeddable`.
- Không trả entity ra API, dùng DTO.

**Spring Data JDBC** là phương án ở giữa: hướng aggregate, không lazy loading.

## Câu hỏi nối tiếp

- **Bug hay gặp khi dùng chung?** `LazyInitializationException`, hoặc sửa entity để hiển thị rồi bị tự ghi xuống DB.
- **Tách thì cập nhật thế nào?** Load entity, map thay đổi vào nó, không tạo entity mới.
- **Bẫy:** "Clean architecture bắt buộc tách entity JPA." Đó là một lựa chọn, không phải luật.
