---
title: "JPA, Hibernate, JdbcTemplate và MyBatis khác nhau thế nào? Khi nào chọn cái nào?"
level: junior
access: free
order: 110
subtopic: setup-mapping
tags: [orm, jdbc, hibernate]
posts: [orm-va-jpa]
related: [jpa-persistence-context-first-level-cache, spring-data-jpa-derived-query-jpql-modifying]
---

## Trả lời ngắn

**JPA** (Jakarta Persistence) là **đặc tả**: bộ annotation và interface như `EntityManager`. **Hibernate** là **một implementation** của JPA, có thêm tính năng riêng. **JdbcTemplate** là lớp mỏng trên JDBC: bạn viết SQL, nó lo connection và map `ResultSet`. **MyBatis** nằm giữa: SQL viết tay trong XML/annotation, map vào object. JPA cho CRUD theo domain; JdbcTemplate/MyBatis khi SQL phức tạp hoặc cần kiểm soát từng câu.

## 1. Bốn thứ khác nhau thế nào?

| Tiêu chí | JPA/Hibernate | JdbcTemplate | MyBatis |
|---|---|---|---|
| Viết SQL | Sinh tự động, JPQL/Criteria | Tự viết | Tự viết, tách khỏi code |
| Trạng thái | Persistence context, dirty checking, lazy loading | Không | Không (chỉ cache đơn giản) |
| Năng suất CRUD | Cao | Thấp | Trung bình |
| Kiểm soát SQL | Thấp, dễ sinh câu bất ngờ | Toàn quyền | Toàn quyền |

**Spring Data JPA** là lớp repository nằm trên JPA, bên dưới vẫn là Hibernate. Cùng bài "tìm user theo email":

```java
// JPA thuần: tự viết JPQL qua EntityManager
em.createQuery("select u from User u where u.email = :e", User.class).setParameter("e", email).getResultList();
// Spring Data JPA: chỉ khai báo, implementation sinh lúc chạy
interface UserRepository extends JpaRepository<User, Long> { Optional<User> findByEmail(String email); }
```

## 2. ORM được gì, mất gì?

- **Được**: giải "object-relational impedance mismatch" (lệch giữa object và bảng): quan hệ, kế thừa, identity.
- **Mất**: sự "ma thuật": N+1, flush ngầm, `LazyInitializationException`.

Nhiều team dùng cả hai: Spring Data JPA cho phần **ghi theo aggregate**, JdbcTemplate hoặc jOOQ cho **báo cáo và truy vấn đọc nặng** (một dạng CQRS nhẹ).

## 3. Vì sao entity cần constructor không tham số và không `final`?

- **No-arg constructor** (ít nhất `protected`): Hibernate tạo instance bằng reflection rồi mới set field.
- **Không `final`**: Hibernate sinh lớp con lúc chạy để làm **proxy lazy**.

```java
@Entity
public class Order {
    protected Order() {}            // cho Hibernate
    public Order(Customer c) { ... } // cho code của bạn
}
```

## Tóm tắt

- JPA là spec, Hibernate là implementation, Spring Data JPA là lớp repository.
- JdbcTemplate: SQL tay, không trạng thái.
- MyBatis: SQL tay, map tự động.
- Ghi theo aggregate dùng ORM; đọc nặng dùng SQL thuần.

## Câu hỏi nối tiếp

- **Đổi Hibernate sang implementation khác dễ không?** Về lý thuyết có (EclipseLink); thực tế ít ai đổi vì hay dùng tính năng riêng của Hibernate.
- **jOOQ khác MyBatis ra sao?** jOOQ dựng SQL bằng Java type-safe, sinh code từ schema; MyBatis viết SQL dạng chuỗi.
- **Xem SQL Hibernate sinh ra?** Bật log `org.hibernate.SQL` hoặc datasource-proxy.
- **Bẫy:** "Dùng ORM thì không cần biết SQL." Ngược lại, phải đọc được SQL Hibernate sinh ra mới dùng an toàn.
