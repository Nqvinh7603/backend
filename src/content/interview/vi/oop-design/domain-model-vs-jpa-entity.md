---
title: "Tách domain model khỏi entity JPA có đáng không?"
level: senior
access: pro
order: 630
subtopic: architecture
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
---

## Trả lời ngắn

**Tuỳ độ phức tạp nghiệp vụ, và phải nêu tiêu chí.** **Tách** domain object khỏi entity JPA cho domain sạch nhưng trả giá **mapping**; với **đa số service CRUD**, **dùng chung entity JPA có kỷ luật** thực dụng hơn.

```mermaid
flowchart TD
  S["Dùng chung"] --> E1["Entity JPA<br/>chứa luôn nghiệp vụ"]
  T["Tách riêng"] --> D["Domain object thuần"]
  D -->|"mapper"| E2["Entity JPA"]
  E1 --> DB["Database"]
  E2 --> DB
```

**3 ý phải nói:**

1. Tách: không no-arg constructor bắt buộc, không setter, không proxy lazy, **test không cần JPA**; nhưng phải viết **mapping**.
2. Tách là mất **dirty checking, lazy loading** tự nhiên và phải tự xử lý cập nhật collection.
3. Dùng chung thì **đóng gói kỹ**; **Spring Data JDBC** là phương án ở giữa.

## 1. Dùng chung entity JPA tốn gì?

- JPA buộc **no-arg constructor** (có thể `protected`), field **không `final`**, `equals/hashCode` cẩn thận với proxy và id sinh sau.
- Logic nghiệp vụ dễ bị **kéo theo chi tiết lưu trữ**: `@OneToMany` quyết định cách aggregate được load.
- **Lazy loading** biến một lời gọi getter thành query ẩn.

## 2. Tách riêng tốn gì?

- **Mapper hai chiều** cho mỗi aggregate; dễ bug khi quên map field mới.
- **Cập nhật**: load entity, map domain đã đổi vào entity (không tạo entity mới, nếu không JPA coi là insert/merge), tự xử lý thêm/xoá phần tử collection.
- **Mất optimistic locking** tự nhiên nếu không mang `version` qua domain.

## 3. Quyết định theo tiêu chí nào?

| Tình huống | Gợi ý |
|---|---|
| CRUD, rule đơn giản | dùng chung entity JPA |
| Domain phức tạp, nhiều invariant, đội lớn | tách, hoặc tách dần cho aggregate phức tạp nhất |
| Persistence không phải JPA (jOOQ, JDBC) | domain thuần tự nhiên, record/repository tự viết |

## 4. Có giải pháp ở giữa không?

Giữ entity JPA nhưng **đóng gói tốt**:
- không setter công khai;
- method nghiệp vụ (`order.addItem(...)`) giữ invariant;
- constructor `protected` cho JPA;
- value object qua `@Embeddable`;
- không lộ entity ra ngoài tầng application.

**Spring Data JDBC** cũng là lựa chọn giữa: hướng aggregate, không lazy loading, mapping đơn giản hơn JPA.

## Câu hỏi nối tiếp

- **Đã gặp bug nào từ dùng chung?** `LazyInitializationException`, hoặc dirty checking ghi ngoài ý muốn khi sửa entity để hiển thị.
- **Clean architecture có bắt buộc tách không?** Dependency rule chỉ đòi domain không phụ thuộc framework; annotation là đánh đổi chấp nhận được với nhiều đội.
- **Bẫy:** "Clean architecture bắt buộc tách entity JPA." Đó là một lựa chọn, không phải luật.
