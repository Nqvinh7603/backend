---
title: "Vì sao không nên dùng ddl-auto=update ở production? Quản lý schema thế nào?"
level: junior
access: pro
order: 130
subtopic: setup-mapping
tags: [schema, migration, flyway]
posts: [orm-va-jpa, jpa-anh-xa-e-learning-va-json]
related: [jpa-vs-hibernate-vs-jdbc-mybatis]
---

## Trả lời ngắn

**`ddl-auto=update`** để Hibernate tự so entity với schema rồi chạy `ALTER`: không xoá cột, không đổi tên, không migrate dữ liệu, không lịch sử, không review được. Production dùng **`validate`** hoặc `none`; schema đi qua công cụ **migration có version** như **Flyway** hoặc **Liquibase**, chạy trong pipeline và được review như code.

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

## 3. Đổi tên cột bảng lớn mà không downtime?

Mẫu **expand/contract** (mở rộng rồi thu gọn):

1. Thêm cột mới.
2. Code ghi cả hai cột.
3. Backfill theo lô.
4. Chuyển đọc sang cột mới.
5. Ngừng ghi cột cũ.
6. Xoá cột cũ ở lần deploy sau.

Mỗi bước tương thích với cả code cũ lẫn mới, nên rolling deploy an toàn.

## 4. Đặt tên bảng cần tránh gì?

Từ khoá SQL như `user`, `order`, `group`: câu sinh ra lỗi cú pháp tuỳ database. Đặt `orders`, `app_user`. Quote bằng `@Table(name = "\"user\"")` được nhưng phải quote mọi nơi.

## Tóm tắt

- Production: `ddl-auto=validate` hoặc `none`.
- Schema đi qua Flyway/Liquibase, review như code.
- Đổi cột lớn: expand/contract qua nhiều lần deploy.
- Tránh tên trùng từ khoá SQL.

## Câu hỏi nối tiếp

- **Rollback migration?** Thường "roll forward" bằng migration mới; không sửa file đã chạy.
- **DDL trên bảng MySQL lớn?** Online DDL (`ALGORITHM=INPLACE/INSTANT`) hoặc gh-ost/pt-osc.
- **PostgreSQL thêm cột có default có khoá lâu không?** Từ bản 11, default không đổi (non-volatile) là tức thời, không viết lại bảng.
- **Bẫy:** "`update` an toàn vì chỉ thêm, không xoá." Chính vì chỉ thêm nên schema trôi dần và lệch giữa các môi trường.
