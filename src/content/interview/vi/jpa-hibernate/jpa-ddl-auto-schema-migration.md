---
title: "Vì sao không nên dùng ddl-auto=update ở production? Quản lý schema thế nào?"
level: junior
access: pro
order: 130
subtopic: setup-mapping
tags: [schema, migration, flyway]
posts: [orm-va-jpa, jpa-anh-xa-e-learning-va-json]
related: [jpa-vs-hibernate-vs-jdbc-mybatis, db-migration-during-rolling-deploy]
quiz:
  question: "Dev đổi tên field `fullName` thành `displayName` trong entity, production để `ddl-auto=update`. Sau deploy chuyện gì xảy ra?"
  options:
    - "Hibernate đổi tên cột và giữ nguyên dữ liệu"
    - "Hibernate xoá cột cũ và tạo cột mới rỗng"
    - "App không khởi động vì schema lệch với entity"
    - "Thêm cột `display_name` rỗng; cột cũ còn đó, dữ liệu không chuyển"
  answer: 3
  why: "`update` chỉ thêm, không đổi tên, không xoá, không migrate dữ liệu. Báo lỗi khi lệch là hành vi của `validate`; đổi tên cột phải đi qua migration Flyway/Liquibase."
---

## Trả lời ngắn

**`ddl-auto=update`** tự chạy `ALTER` theo entity nhưng không xoá cột, không đổi tên, không migrate dữ liệu, không lịch sử, không review được. Production dùng **`validate`** hoặc `none`; schema đi qua **migration có version** như **Flyway** hoặc **Liquibase**.

```mermaid
flowchart TD
  W["viết file migration<br/>có version"] --> R["review trong PR"]
  R --> P["pipeline chạy Flyway"]
  P --> S["schema lên version mới"]
  S --> V["app khởi động<br/>ddl-auto=validate"]
```

**3 ý phải nói:**

1. Production: **`ddl-auto=validate`** hoặc `none`; `update` làm schema **trôi dần, lệch giữa các môi trường**.
2. Schema đi qua **Flyway/Liquibase**, review như code; không sửa file đã chạy, lỗi thì **roll forward** bằng migration mới.
3. Đổi cột trên bảng lớn: **expand/contract** qua nhiều lần deploy; tránh tên bảng trùng **từ khoá SQL**.

## 1. `update` hỏng ở đâu?

- **Đổi tên field** thành cột mới; cột cũ vẫn đó, dữ liệu như bị mất.
- **Không biết trước DDL**: một `ALTER` khoá bảng 100 triệu dòng có thể gây downtime.
- **Nhiều instance** khởi động cùng lúc có thể chạy DDL đồng thời.
- **`create`/`create-drop`** lỡ bật ở production là xoá sạch dữ liệu.

## 2. Flyway hoạt động thế nào?

File `V3__add_order_status.sql` chạy **đúng một lần**, ghi lại trong bảng `flyway_schema_history`. Hibernate để `validate` để phát hiện lệch mapping lúc khởi động.

```properties
spring.jpa.hibernate.ddl-auto=validate
spring.flyway.enabled=true      # chạy src/main/resources/db/migration/V*.sql
```

Đổi tên cột bảng lớn mà không downtime thì dùng mẫu expand/contract qua nhiều lần deploy; chi tiết ở câu [Thay đổi schema khi deploy không downtime](/interview/devops/db-migration-during-rolling-deploy/).

## 3. Đặt tên bảng cần tránh gì?

Từ khoá SQL như `user`, `order`, `group`: câu sinh ra lỗi cú pháp tuỳ database. Đặt `orders`, `app_user`. Quote bằng `@Table(name = "\"user\"")` được nhưng phải quote mọi nơi.

## Câu hỏi nối tiếp

- **Rollback migration?** Thường "roll forward" bằng migration mới; không sửa file đã chạy.
- **DDL trên bảng MySQL lớn?** Online DDL (`ALGORITHM=INPLACE/INSTANT`) hoặc gh-ost/pt-osc.
- **PostgreSQL thêm cột có default có khoá lâu không?** Từ bản 11, default không đổi (non-volatile) là tức thời, không viết lại bảng.
- **Bẫy:** "`update` an toàn vì chỉ thêm, không xoá." Chính vì chỉ thêm nên schema trôi dần và lệch giữa các môi trường.
