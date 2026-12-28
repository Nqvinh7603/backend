---
status: hidden
title: "Tạo user database cho app theo least privilege thế nào: tách user app, migration và chỉ đọc ra sao?"
level: junior
access: pro
order: 1710
subtopic: db-ops
tags: [postgresql, mysql, security, least-privilege, database]
posts: [backup-restore-postgresql-khoi-phuc-duoc]
related: [aws-iam-user-role-policy, secret-committed-to-repo, mysql-vs-postgresql-ops-view]
quiz:
  question: "App Spring Boot kết nối PostgreSQL bằng user `postgres`. Rủi ro lớn nhất là gì?"
  options:
    - "Lỗi SQL injection hay lộ mật khẩu là kẻ tấn công có toàn quyền, kể cả `DROP DATABASE`"
    - "User `postgres` bị giới hạn số kết nối nên app chạy chậm"
    - "PostgreSQL không cho user `postgres` dùng qua JDBC"
    - "Không có rủi ro nếu database nằm trong private subnet"
  answer: 0
  why: "`postgres` là superuser: đọc, xoá mọi thứ, chạy lệnh hệ thống qua `COPY ... PROGRAM`. App chỉ cần đọc ghi bảng. Private subnet chặn người ngoài, không chặn lỗi trong chính app."
  wrong:
    - "`postgres` không bị giới hạn kết nối riêng; vấn đề của user này là quyền, không phải tốc độ."
    - "JDBC đăng nhập bằng `postgres` bình thường nếu `pg_hba.conf` cho phép."
    - "Private subnet chỉ chặn kết nối từ ngoài; SQL injection đi qua chính app nên vẫn mang quyền superuser."
---

## Trả lời ngắn

Mỗi việc một user, chỉ đủ quyền cho việc đó (least privilege). App không bao giờ dùng superuser.

| User | Quyền | Ai dùng |
| --- | --- | --- |
| `migrator` | chủ schema, `CREATE`, `ALTER` | Flyway lúc deploy |
| `app_rw` | `SELECT, INSERT, UPDATE, DELETE` | app lúc chạy |
| `report_ro` | `SELECT` | BI, người tra cứu |

**3 ý phải nói:**

1. App không được `DROP` hay `ALTER`.
2. Bảng tạo sau cần default privileges.
3. Mỗi môi trường một mật khẩu.

## 1. Tách user cho Flyway và app trên PostgreSQL

Lúc chạy, `OrderRepository` chỉ đọc và ghi dòng. Vậy cho app đăng nhập bằng `app_rw`, còn Flyway dùng `migrator` qua `spring.flyway.user`. Trên PostgreSQL:

```sql
CREATE ROLE app_rw LOGIN PASSWORD '...';
GRANT CONNECT ON DATABASE shop TO app_rw;
GRANT USAGE ON SCHEMA public TO app_rw;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_rw;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_rw;  -- cột serial cần quyền trên sequence
ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_rw;
ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO app_rw;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;                     -- PostgreSQL 14 trở xuống: ai cũng tạo bảng được
```

`GRANT ... ON ALL TABLES` chỉ tính các bảng đang có. Hai lệnh `ALTER DEFAULT PRIVILEGES` lo phần bảng và sequence mà `migrator` tạo về sau.

## 2. User MySQL gắn với host

`'app'@'10.0.%'` chỉ đăng nhập được từ dải mạng `10.0.x.x`. Cùng tên `app` nhưng khác host là một user khác, có quyền riêng. Cấp bằng `GRANT SELECT, INSERT, UPDATE, DELETE ON shop.* TO 'app'@'10.0.%'`, rồi xem lại bằng `SHOW GRANTS FOR 'app'@'10.0.%'`.

## 3. Least privilege giảm thiệt hại khi bị SQL injection

Câu SQL của kẻ tấn công chạy bằng quyền của app. Với `app_rw`, chúng đọc và sửa được dữ liệu trong bảng, vẫn rất tệ, nhưng `DROP TABLE` thì bị từ chối. Với `postgres`, chúng xoá được cả database, thậm chí chạy lệnh hệ điều hành qua `COPY ... PROGRAM`. Database nằm trong private subnet cũng vậy, vì câu SQL đi qua chính app.

Tách user còn giúp truy vết: thêm `%u` vào `log_line_prefix` là mỗi dòng log PostgreSQL có tên user.

## Câu hỏi nối tiếp

- **Read-only nhanh trên PostgreSQL 14+?** `GRANT pg_read_all_data TO report_ro;`
- **Mật khẩu để đâu?** Secrets Manager, Parameter Store hoặc biến CI masked; không để trong Git.
- **Đổi mật khẩu DB không downtime?** Tạo user thứ hai cùng quyền, chuyển app sang, rồi mới khoá user cũ.
- **Bẫy:** Quên default privileges thì hôm nay vẫn chạy. Tuần sau migration thêm bảng mới, app mới báo `permission denied`.
