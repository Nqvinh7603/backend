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

Trả thẳng entity ra API dễ lộ dữ liệu, sinh N+1 và lặp vô hạn. Trả DTO (`record`), hoặc query thẳng ra DTO bằng projection.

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

## 1. Trả entity làm lộ `passwordHash` trong JSON

Mở tab Network của trình duyệt, xem response của `GET /users/7`, và `passwordHash` hiện ra ngay cạnh email. Controller đã return entity `User`, còn Jackson xuất mọi property có getter, nó không biết field nào cần giấu.

Quan hệ giữa các entity gây thêm hai lỗi. `Order` có `items`, mỗi item lại trỏ về `order`, nên Jackson chạy vòng tới khi văng lỗi. Còn mỗi quan hệ LAZY nó chạm vào là thêm một câu SELECT, hoặc một `LazyInitializationException` nếu session đã đóng.

## 2. Query thẳng ra DTO cho trang danh sách

Trang đó hiện mã đơn, tên khách, tổng tiền. Khai một `record` đúng ba thứ ấy rồi cho JPQL đổ thẳng vào:

```java
public record OrderSummary(Long id, String customerName, BigDecimal total) {}

@Query("""
  select new com.shop.OrderSummary(o.id, c.name, o.total)
  from Order o join o.customer c where o.status = :status""")
List<OrderSummary> findSummaries(Status status);   // 1 câu SQL, 3 cột
```

SQL không kéo cột thừa, và Hibernate cũng không phải giữ entity nào để theo dõi thay đổi.

## 3. Khi ghi vẫn load entity rồi map sang DTO

Đổi trạng thái đơn thì cần entity, vì dirty checking chỉ lưu giúp bạn khi object đang managed. Load đơn, sửa field, rồi map sang DTO ngay trong service trước khi trả ra ngoài. Cách này tốn thêm vài class và code map, bù lại đổi tên một field trong entity không làm vỡ app của client.

## Câu hỏi nối tiếp

- **Map entity sang DTO ở đâu?** Trong service, khi transaction còn mở. Nhiều field quá thì dùng MapStruct cho đỡ viết tay.
- **Request có cần DTO riêng không?** Có, để client không gửi được field cấm như `role`.
- **Bẫy:** Đánh `@JsonIgnore` lên `passwordHash` chỉ giấu được field đó. Ai thêm một field nhạy cảm mới mà quên annotation thì lại lộ.
