---
title: "Vì sao không nên trả entity JPA thẳng ra API? Dùng DTO và projection thế nào?"
level: junior
access: pro
order: 420
subtopic: spring-data-queries
tags: [dto, projection, jackson]
posts: [jpa-anh-xa-e-learning-va-json, jpa-persistence-context-va-n-plus-1, dto-response-va-validation-rest-spring, thiet-ke-rest-api-spring-boot, pet-project-api-va-trien-khai]
related: [jpa-lazyinitializationexception-osiv, jpa-fetch-type-lazy-vs-eager, jpa-n-plus-one-problem, put-vs-patch-rest-api]
quiz:
  question: "Controller trả thẳng entity `User`, có field `passwordHash` và quan hệ hai chiều với `orders`. Chuyện gì có thể xảy ra?"
  options:
    - "Lộ `passwordHash` và lặp vô hạn khi Jackson serialize hai chiều"
    - "Không sao: Jackson tự bỏ qua field nhạy cảm của entity"
    - "Jackson chỉ serialize field `@Id`, phần còn lại bỏ qua"
    - "Spring tự chuyển entity sang DTO trước khi trả về"
  answer: 0
  why: "Jackson serialize mọi getter, kể cả field nhạy cảm và quan hệ hai chiều (lặp vô hạn, N+1). Không có gì tự lọc; map sang DTO `record` để response là một hợp đồng riêng."
  wrong:
    - "Jackson không biết field nào nhạy cảm; nó serialize mọi getter trừ khi bạn tự đánh `@JsonIgnore`."
    - "Jackson không quan tâm annotation JPA: mọi property có getter đều được xuất, không riêng `@Id`."
    - "Spring trả về đúng object bạn return; việc map sang DTO phải do code của bạn làm."
---

## Trả lời ngắn

Trả thẳng **entity** ra API gây **lộ dữ liệu, N+1 và lặp vô hạn**. Trả **DTO** (`record`), hoặc query thẳng ra DTO bằng **projection**.

```mermaid
flowchart TD
  Q{"Việc gì?"} -->|"đọc, danh sách"| P["projection record<br/>chỉ lấy cột cần"]
  Q -->|"ghi"| E["load entity, sửa field"]
  E --> M["service map sang DTO"]
  P --> R["trả DTO ra API"]
  M --> R
```

**3 ý phải nói:**

1. Trả entity dễ lộ field như `passwordHash`.
2. Đọc thì dùng projection, ghi thì dùng entity.
3. `@JsonIgnore` chỉ vá, không tách được hợp đồng.

## 1. Trả entity hay gặp lỗi gì?

Giống đưa khách cả cuốn sổ kho thay vì hoá đơn: khách thấy cả thứ không nên thấy.

- Lộ field nhạy cảm như `passwordHash`.
- Quan hệ hai chiều (`Order` → `items` → `order`) làm Jackson lặp vô hạn.
- Mỗi quan hệ LAZY Jackson chạm vào là thêm một câu SELECT hoặc một exception.

## 2. Projection viết thế nào?

```java
public record OrderSummary(Long id, String customerName, BigDecimal total) {}

@Query("""
  select new com.shop.OrderSummary(o.id, c.name, o.total)
  from Order o join o.customer c where o.status = :status""")
List<OrderSummary> findSummaries(Status status);   // 1 câu SQL, 3 cột
```

## 3. Khi nào dùng entity, khi nào projection?

| | Entity | Projection DTO |
|---|---|---|
| Dùng cho | sửa và lưu | màn hình đọc, danh sách |
| Theo dõi thay đổi | có | không |
| Số cột lấy | mọi cột | chỉ cột cần |

## Câu hỏi nối tiếp

- **Map entity sang DTO ở đâu?** Trong service, bên trong transaction; MapStruct bớt code tay.
- **Request có cần DTO riêng không?** Có, để client không gửi được field cấm như `role`.
- **Bẫy:** "Thêm `@JsonIgnore` là đủ." Cấu trúc database vẫn thành hợp đồng API.
