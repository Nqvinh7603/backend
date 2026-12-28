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

JPA là đặc tả, Hibernate là thư viện làm theo đặc tả đó, Spring Data JPA thêm repository bên trên. JdbcTemplate và MyBatis để bạn tự viết SQL.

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

## 1. `findByEmail` đi qua Spring Data, JPA và Hibernate

```java
interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmail(String email);   // Spring Data tự sinh query
}
```

Spring Data JPA đọc tên method, dựng query rồi gọi `EntityManager`. `EntityManager` là interface của JPA, chưa có code xử lý. Hibernate implement interface đó: dịch query thành SQL, gửi qua JDBC, biến dòng kết quả thành object `User`.

JdbcTemplate đi đường ngắn hơn. Bạn đưa câu SQL và cách đọc từng dòng, nó lo mở, đóng connection. MyBatis cũng nhận SQL viết tay, đặt trong XML hoặc annotation, và map cột vào object giúp bạn.

## 2. Khi nào dùng JPA, khi nào viết SQL tay

Phần tạo, sửa, xoá đơn nên chọn Spring Data JPA. CRUD gần như có sẵn, và Hibernate theo dõi entity nên sửa field là tự có UPDATE.

Báo cáo doanh thu với năm bảng JOIN và window function thì viết SQL rồi chạy bằng JdbcTemplate, MyBatis hoặc jOOQ. Ép vào JPQL vừa khó viết vừa khó biết câu nào thật sự chạy. Một ứng dụng dùng cả hai kiểu là chuyện bình thường.

## 3. Yêu cầu của Hibernate với class entity

Nó tạo object bằng reflection nên cần constructor không tham số, `protected` là đủ. Nó cũng sinh lớp con làm proxy cho quan hệ LAZY, nên class đừng để `final`. Đây là lý do `record` không làm entity được.

## Câu hỏi nối tiếp

- **Đổi Hibernate sang thư viện khác dễ không?** Lý thuyết thì đổi sang EclipseLink được, thực tế ít ai làm.
- **Xem SQL Hibernate sinh ra ở đâu?** Bật log `org.hibernate.SQL` ở mức DEBUG.
- **Bẫy:** Coi ORM là lý do để khỏi học SQL thì một vòng lặp sinh 101 câu query cũng không nhận ra.
