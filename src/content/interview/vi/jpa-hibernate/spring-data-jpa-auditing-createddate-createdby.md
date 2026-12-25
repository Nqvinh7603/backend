---
title: "Làm sao để Spring Data JPA tự điền createdAt, updatedAt và createdBy cho entity?"
level: junior
access: pro
order: 430
subtopic: spring-data-queries
tags: [spring-data-jpa, auditing, entity]
posts: [orm-va-jpa]
related: [jpa-entity-vs-dto-api-response, spring-data-jpa-derived-query-jpql-modifying]
quiz:
  question: "Entity có `@CreatedDate` và `@EntityListeners(AuditingEntityListener.class)`, nhưng `createdAt` vẫn null sau khi save. Nguyên nhân hay gặp nhất?"
  options:
    - "Chưa có `@EnableJpaAuditing` trên một class cấu hình"
    - "Field phải có kiểu `String`"
    - "Thiếu `@Transactional` trên entity"
    - "`@CreatedDate` chỉ chạy với câu native SQL"
  answer: 0
  why: "Auditing chỉ hoạt động khi được bật bằng `@EnableJpaAuditing`. Thiếu nó thì các annotation trên field không được ai xử lý, nên field giữ nguyên null."
  wrong:
    - "`@CreatedDate` dùng với kiểu thời gian như `Instant`, không cần `String`."
    - "`@Transactional` không đặt trên entity và không liên quan đến auditing."
    - "Auditing chạy khi lưu entity qua JPA, không phải với native SQL."
---

## Trả lời ngắn

Dùng **auditing** của Spring Data JPA. Bật `@EnableJpaAuditing`, gắn `AuditingEntityListener` lên entity, rồi đánh dấu field. "Người dùng hiện tại" do bean `AuditorAware` trả về.

| Annotation | Điền gì |
|---|---|
| `@CreatedDate` | Thời điểm tạo |
| `@LastModifiedDate` | Thời điểm sửa gần nhất |
| `@CreatedBy` | Ai tạo |
| `@LastModifiedBy` | Ai sửa gần nhất |

**3 ý phải nói:**

1. Bật bằng `@EnableJpaAuditing`.
2. Entity cần `AuditingEntityListener`.
3. `@CreatedBy` cần một bean `AuditorAware`.

## 1. Entity viết thế nào?

```java
@MappedSuperclass
@EntityListeners(AuditingEntityListener.class)
abstract class BaseEntity {
    @CreatedDate
    private Instant createdAt;

    @LastModifiedDate
    private Instant updatedAt;

    @CreatedBy
    private String createdBy;
}
```

Entity khác `extends BaseEntity` là có đủ ba cột.

## 2. Ai là "người dùng hiện tại"?

```java
@Configuration
@EnableJpaAuditing
class JpaConfig {
    @Bean
    AuditorAware<String> auditor() {
        return () -> Optional.ofNullable(SecurityContextHolder.getContext().getAuthentication())
            .filter(Authentication::isAuthenticated)
            .map(Authentication::getName);
    }
}
```

## Câu hỏi nối tiếp

- **Sao không tự gán trong service?** Dễ quên ở một chỗ nào đó. Auditing chạy cho mọi lần lưu entity.
- **Câu `@Modifying` update có cập nhật `updatedAt` không?** Không. Câu update hàng loạt chạy thẳng xuống DB, không qua entity listener.
- **Bẫy:** quên `@EnableJpaAuditing`. Không có lỗi nào, các field chỉ lặng lẽ null.
