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

Dùng auditing của Spring Data JPA: bật `@EnableJpaAuditing`, gắn `AuditingEntityListener` lên entity rồi đánh dấu field. Tên người dùng lấy từ bean `AuditorAware`.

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

## 1. Khai báo các cột auditing trong `BaseEntity`

`orderRepository.save(order)` chạy tới lúc INSERT thì `AuditingEntityListener` ghi giờ hiện tại vào `createdAt` và `updatedAt`, ghi tên người đang đăng nhập vào `createdBy`. Service không phải gán gì. Đặt ba field ở lớp cha để entity nào `extends BaseEntity` cũng có:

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

Những lần sửa sau chỉ `updatedAt` đổi, và chỉ khi entity có field thay đổi thật.

## 2. Lấy tên người dùng cho `createdBy` bằng `AuditorAware`

Listener không biết gì về Spring Security. Nó hỏi bean `AuditorAware`, còn bean này đọc người dùng trong `SecurityContextHolder`:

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

Job chạy theo lịch không có ai đăng nhập, nên `createdBy` sẽ null; muốn rõ ràng thì trả về một tên như `system`. Còn request chưa đăng nhập đi qua Spring Security vẫn có một authentication ẩn danh, và cột sẽ ghi `anonymousUser`.

## Câu hỏi nối tiếp

- **Sao không tự gán trong service?** Có mười chỗ lưu thì sớm muộn cũng quên một chỗ. Auditing chạy cho mọi lần lưu entity.
- **Câu `@Modifying` update có cập nhật `updatedAt` không?** Không, câu đó chạy thẳng xuống DB, không qua listener. Phải tự set `updatedAt` trong câu update.
- **Bẫy:** Quên `@EnableJpaAuditing` thì app vẫn chạy, không một dòng lỗi, tới lúc mở bảng ra mới thấy `created_at` toàn null.
