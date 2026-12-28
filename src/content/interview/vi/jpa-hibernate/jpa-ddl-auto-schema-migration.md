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

`ddl-auto=update` không đổi tên cột, không chuyển dữ liệu, không để lại lịch sử. Production dùng `validate`, còn schema đi qua migration có version (Flyway, Liquibase).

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

## 1. Đổi tên field với `update` tạo ra một cột rỗng

Dev đổi `fullName` thành `displayName` rồi deploy. Hibernate thấy một field chưa có cột nên thêm `display_name` rỗng. Cột `full_name` và dữ liệu vẫn nằm đó, nhưng app không đọc nữa, nên người dùng thấy tên mình biến mất.

Câu `ALTER` chỉ sinh ra lúc app khởi động, không ai xem trước được. Nếu nó khoá một bảng 100 triệu dòng, các request vào bảng đó phải chờ. Để nhầm `create` hoặc `create-drop` thì Hibernate xoá bảng rồi tạo lại, mất hết dữ liệu.

## 2. Flyway chạy mỗi file migration một lần

Bạn viết file `V3__add_order_status.sql`, đồng nghiệp review trong PR. Flyway chạy file đó một lần trên mỗi database rồi ghi vào bảng `flyway_schema_history`. Sau đó Hibernate so entity với bảng, thiếu cột hay sai kiểu thì app dừng lúc khởi động.

```properties
spring.jpa.hibernate.ddl-auto=validate
spring.flyway.enabled=true
```

Đổi tên cột trên bảng lớn cần nhiều bước, xem [Thay đổi schema khi deploy không downtime](https://steelreed.com/interview/devops/db-migration-during-rolling-deploy/).

## 3. Tên bảng trùng từ khoá SQL gây lỗi cú pháp

Entity `Order` mặc định ra bảng `order`, trùng với `ORDER BY`. `user` và `group` cũng vậy. Đặt là `orders`, `app_user` để khỏi bọc ngoặc kép ở mọi câu SQL.

## Câu hỏi nối tiếp

- **Rollback migration thế nào?** Thường viết migration mới để sửa lại (roll forward), không sửa file đã chạy.
- **PostgreSQL thêm cột có default có khoá lâu không?** Từ bản 11, default cố định gần như tức thời vì không phải ghi lại bảng.
- **Bẫy:** `update` không xoá gì nên trông có vẻ an toàn. Dùng lâu thì cột thừa tích lại, schema ở dev, staging và production lệch nhau mà không có file nào ghi lại.
