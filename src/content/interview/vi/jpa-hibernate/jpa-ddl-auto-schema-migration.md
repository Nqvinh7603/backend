---
title: "Vì sao không nên dùng ddl-auto=update ở production? Quản lý schema thế nào?"
level: junior
access: free
order: 130
subtopic: setup-mapping
tier: extended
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
  wrong:
    - "Hibernate không biết `displayName` là `fullName` đổi tên; nó chỉ thấy một field mới chưa có cột."
    - "`update` không bao giờ xoá cột; cột `full_name` và dữ liệu trong đó vẫn nằm nguyên."
    - "Dừng khởi động khi schema lệch là hành vi của `validate`. `update` thì lặng lẽ thêm cột còn thiếu."
---

## Trả lời ngắn

**`ddl-auto=update`** tự sửa bảng nhưng không đổi tên cột, không chuyển dữ liệu, không để lại lịch sử. Production dùng **`validate`**; schema đi qua **migration có version** (Flyway).

```mermaid
flowchart TD
  W["viết file migration"] --> R["review trong PR"]
  R --> P["pipeline chạy Flyway"]
  P --> V["app khởi động<br/>ddl-auto=validate"]
```

**3 ý phải nói:**

1. Production để `validate` hoặc `none`.
2. Schema là code: có version, được review.
3. Migration lỗi thì viết migration mới sửa, không sửa file cũ.

## 1. `update` hỏng ở đâu?

Giống thợ tự sửa nhà theo bản vẽ mới mà không ghi sổ: thêm phòng thì được, đổi tên phòng thì xây phòng mới, đồ đạc vẫn nằm phòng cũ.

- Đổi tên field: tạo cột mới rỗng, cột cũ còn đó, dữ liệu như mất.
- Không biết trước câu `ALTER`: lock bảng 100 triệu dòng có thể làm sập app.
- Lỡ bật `create`/`create-drop` ở production là xoá sạch dữ liệu.

## 2. Flyway hoạt động thế nào?

File `V3__add_order_status.sql` chạy **đúng một lần** và được ghi vào bảng `flyway_schema_history`. Hibernate `validate` báo lỗi lúc khởi động nếu entity lệch bảng.

```properties
spring.jpa.hibernate.ddl-auto=validate
spring.flyway.enabled=true
```

Đổi tên cột bảng lớn không downtime: xem [Thay đổi schema khi deploy không downtime](https://steelreed.com/interview/devops/db-migration-during-rolling-deploy/).

## 3. Đặt tên bảng cần tránh gì?

Từ khoá SQL như `user`, `order`, `group` gây lỗi cú pháp. Đặt `app_user`, `orders`.

## Câu hỏi nối tiếp

- **Rollback migration thế nào?** Thường "roll forward": viết migration mới sửa lại, không sửa file đã chạy.
- **PostgreSQL thêm cột có default có khoá lâu không?** Từ bản 11, default cố định là tức thời.
- **Bẫy:** "`update` an toàn vì chỉ thêm." Chính vì chỉ thêm nên schema trôi dần, lệch giữa các môi trường.
