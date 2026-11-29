---
title: "Tách domain model khỏi entity JPA có đáng không?"
level: senior
access: pro
order: 630
subtopic: architecture
tags: [architecture, jpa, domain-model]
posts: [kien-truc-layered-hexagonal-clean]
related: [hexagonal-ports-and-adapters, ddd-entity-value-object-aggregate, layered-architecture-entity-dto]
---

## Trả lời ngắn

**Tuỳ độ phức tạp nghiệp vụ.** **Tách** (domain object thuần Java + entity JPA riêng + mapper) cho domain sạch: không no-arg constructor bắt buộc, không setter, không proxy lazy, invariant chặt, test không cần JPA; nhưng phải trả **mapping**, mất **dirty checking/lazy loading** tự nhiên và tự xử lý cập nhật collection. Với **đa số service CRUD hoặc domain vừa phải**, **dùng chung entity JPA làm domain model (có kỷ luật)** thực dụng hơn.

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

## Tóm tắt

- "Tuỳ" phải đi kèm tiêu chí cụ thể.
- Tách: domain sạch, trả giá mapping và mất tiện ích JPA.
- Dùng chung: thực dụng, nhưng phải đóng gói kỹ.
- Spring Data JDBC là phương án giữa.

## Câu hỏi nối tiếp

- **Đã gặp bug nào từ dùng chung?** `LazyInitializationException`, hoặc dirty checking ghi ngoài ý muốn khi sửa entity để hiển thị.
- **Clean architecture có bắt buộc tách không?** Dependency rule chỉ đòi domain không phụ thuộc framework; annotation là đánh đổi chấp nhận được với nhiều đội.
- **Bẫy:** "Clean architecture bắt buộc tách entity JPA." Đó là một lựa chọn, không phải luật.
