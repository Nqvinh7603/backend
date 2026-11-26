---
title: "Vì sao không nên dùng ddl-auto=update ở production? Quản lý schema thế nào?"
level: junior
access: pro
order: 20
tags: [schema, migration, flyway]
posts: [orm-va-jpa, jpa-anh-xa-e-learning-va-json]
related: [jpa-vs-hibernate-vs-jdbc-mybatis]
---

## Trả lời ngắn

`ddl-auto=update` để Hibernate tự so entity với schema rồi chạy `ALTER`: nó không xoá cột, không đổi tên, không migrate dữ liệu, không có lịch sử và không review được. Ở production dùng `validate` hoặc `none`, còn schema đi qua công cụ migration có version như Flyway hoặc Liquibase, chạy trong pipeline và được review như code.

## Giải thích sâu

Vấn đề của `update`:

- Đổi tên field thành cột mới, cột cũ vẫn nằm đó, dữ liệu "mất".
- Không biết câu DDL nào sẽ chạy trên bảng 100 triệu dòng; một `ALTER` khoá bảng có thể gây downtime.
- Nhiều instance khởi động cùng lúc có thể chạy DDL đồng thời.
- `create-drop` hay `create` lỡ bật ở prod là xoá sạch dữ liệu.

Flyway: file `V3__add_order_status.sql` chạy đúng một lần, lưu trong `flyway_schema_history`. Hibernate để `validate` để phát hiện lệch mapping lúc khởi động.

Đổi tên cột trên bảng lớn không downtime dùng mẫu expand/contract: (1) thêm cột mới; (2) code ghi cả hai cột; (3) backfill theo lô; (4) chuyển đọc sang cột mới; (5) ngừng ghi cột cũ; (6) xoá cột cũ ở lần deploy sau. Mỗi bước tương thích với cả phiên bản code cũ và mới, nên rolling deploy an toàn.

Tránh đặt tên bảng/cột trùng từ khoá SQL như `user`, `order`, `group`: câu sinh ra lỗi cú pháp tuỳ database. Đặt `orders`, `app_user`, hoặc quote bằng `@Table(name = "\"user\"")` (kém khuyến khích vì phải quote mọi nơi).

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: rollback migration thế nào? Thường là "roll forward" bằng migration mới, không sửa file đã chạy.
- Ý Senior: với MySQL lớn dùng online DDL (`ALGORITHM=INPLACE/INSTANT`) hoặc gh-ost/pt-osc; PostgreSQL thêm cột có default từ bản 11 là tức thời.
- **Hiểu lầm thường gặp:** `update` an toàn vì "chỉ thêm, không xoá". Chính vì chỉ thêm nên schema trôi dần và lệch giữa các môi trường.
