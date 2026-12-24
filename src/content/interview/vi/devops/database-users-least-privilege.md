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

Mỗi việc một user, **chỉ đủ quyền** cho việc đó (least privilege: quyền tối thiểu). Thường có ba: **migration**, **app**, **readonly**. Không app nào dùng **superuser**.

| User | Quyền | Ai dùng |
| --- | --- | --- |
| `migrator` | chủ schema, `CREATE`, `ALTER` | Flyway lúc deploy |
| `app_rw` | `SELECT, INSERT, UPDATE, DELETE` | app lúc chạy |
| `report_ro` | `SELECT` | BI, người tra cứu |

**3 ý phải nói:**

1. App không được `DROP` hay `ALTER`.
2. Cấp quyền cho bảng tạo sau bằng default privileges.
3. Mật khẩu mỗi môi trường khác nhau.

## 1. Cấp quyền trong PostgreSQL thế nào?

Giống thẻ từ khách sạn: khách mở phòng mình, lao công mở các tầng, chỉ quản lý có thẻ tổng.

```sql
CREATE ROLE app_rw LOGIN PASSWORD '...';
GRANT CONNECT ON DATABASE shop TO app_rw;
GRANT USAGE ON SCHEMA public TO app_rw;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_rw;
ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_rw;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_rw;  -- cột serial cần quyền trên sequence
REVOKE CREATE ON SCHEMA public FROM PUBLIC;                     -- PostgreSQL 14 trở xuống: ai cũng tạo bảng được
```

`ALTER DEFAULT PRIVILEGES` để bảng Flyway tạo sau này (bằng user `migrator`) cũng tự cấp quyền cho app.

## 2. MySQL khác gì?

- User gồm cả **host**: `'app'@'10.0.%'` chỉ đăng nhập được từ dải mạng đó.
- `GRANT SELECT, INSERT, UPDATE, DELETE ON shop.* TO 'app'@'10.0.%';`
- `SHOW GRANTS FOR 'app'@'10.0.%';` để kiểm lại.

## 3. Lợi gì khi có sự cố?

- SQL injection chỉ đọc ghi được bảng, không xoá được database.
- Lộ mật khẩu report chỉ lộ dữ liệu đọc, không sửa được.
- Log của database cho biết user nào làm gì.

## Câu hỏi nối tiếp

- **Read-only nhanh trên PostgreSQL 14+?** `GRANT pg_read_all_data TO report_ro;`
- **Mật khẩu để đâu?** Secrets Manager, Parameter Store hoặc biến CI masked; không trong Git.
- **Đổi mật khẩu DB không downtime?** Tạo user thứ hai cùng quyền, chuyển app sang, rồi mới khoá user cũ.
- **Bẫy:** cấp quyền xong, tuần sau migration tạo bảng mới, app lỗi `permission denied` vì quên default privileges.
