---
title: "JPA, Hibernate, JdbcTemplate và MyBatis khác nhau thế nào? Khi nào chọn cái nào?"
level: junior
access: free
order: 110
subtopic: setup-mapping
tags: [orm, jdbc, hibernate]
posts: [mybatis-co-ban-spring-boot, orm-va-jpa]
related: [jpa-persistence-context-first-level-cache, spring-data-jpa-derived-query-jpql-modifying]
quiz:
  question: "Câu nào mô tả đúng quan hệ giữa JPA, Hibernate và Spring Data JPA?"
  options:
    - "Hibernate là đặc tả, JPA là implementation của nó"
    - "Spring Data JPA là implementation thay thế cho Hibernate"
    - "JPA là spec, Hibernate implement nó, Spring Data JPA thêm repository"
    - "JPA và Hibernate là hai tên của cùng một thư viện"
  answer: 2
  why: "JPA chỉ là API và annotation, Hibernate là implementation chạy thật, Spring Data JPA dựng repository trên JPA. Spring Data không thay Hibernate; nó vẫn cần một JPA provider."
  wrong:
    - "Ngược lại: JPA là đặc tả (API và annotation), còn Hibernate là thư viện implement nó."
    - "Spring Data JPA không tự chạy SQL; nó dựng repository trên một JPA provider, thường chính là Hibernate."
    - "JPA chỉ là bộ interface và annotation. Hibernate là một implementation trong số nhiều cái, như EclipseLink."
---

## Trả lời ngắn

**JPA** là **đặc tả**, **Hibernate** là **thư viện làm theo đặc tả**, **Spring Data JPA** thêm repository bên trên. **JdbcTemplate**, **MyBatis** để bạn tự viết SQL.

```mermaid
flowchart TD
  R["Spring Data JPA"] --> J["JPA: đặc tả"]
  J --> H["Hibernate: implementation"]
  H --> D["JDBC"]
  T["JdbcTemplate, MyBatis<br/>SQL viết tay"] --> D
```

**3 ý phải nói:**

1. JPA là spec, Hibernate là implementation.
2. JdbcTemplate, MyBatis cho bạn toàn quyền với SQL.
3. Dùng ORM vẫn phải đọc được SQL nó sinh ra.

## 1. Bốn thứ khác nhau thế nào?

Giống luật giao thông (JPA) và hãng xe làm theo luật (Hibernate); còn JdbcTemplate là tự lái xe số sàn.

| | JPA/Hibernate | JdbcTemplate | MyBatis |
|---|---|---|---|
| Viết SQL | tự sinh | tự viết | tự viết, tách khỏi code |
| Theo dõi thay đổi | có | không | không |
| Làm CRUD nhanh | cao | thấp | trung bình |
| Kiểm soát SQL | thấp | toàn quyền | toàn quyền |

## 2. Chọn cái nào?

- CRUD theo domain, ghi dữ liệu: Spring Data JPA.
- Báo cáo, truy vấn đọc nặng: JdbcTemplate, MyBatis hoặc jOOQ.
- Nhiều team dùng cả hai trong một ứng dụng.

```java
interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmail(String email);   // Spring Data tự sinh query
}
```

## 3. Vì sao entity cần constructor rỗng và không `final`?

Hibernate tạo object bằng reflection (cần constructor không tham số) và sinh lớp con làm proxy lazy (nên class không được `final`).

## Câu hỏi nối tiếp

- **Đổi Hibernate sang thư viện khác dễ không?** Về lý thuyết có (EclipseLink); thực tế ít ai đổi.
- **Xem SQL Hibernate sinh ra?** Bật log `org.hibernate.SQL`.
- **Bẫy:** "Dùng ORM thì không cần biết SQL." Ngược lại, phải đọc được SQL mới dùng an toàn.
