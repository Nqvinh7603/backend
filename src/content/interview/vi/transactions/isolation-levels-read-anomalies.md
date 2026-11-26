---
title: "Các isolation level chặn những hiện tượng nào: dirty read, non-repeatable read, phantom read?"
level: junior
access: free
order: 20
tags: [isolation, anomalies, mysql, postgresql]
posts: [transaction-isolation-locking, transaction-gay-hai-va-cach-tim]
related: [acid-transaction-properties, mvcc-read-view-innodb-postgresql, lost-update-write-skew-serializable]
---

## Trả lời ngắn

Dirty read: đọc dữ liệu transaction khác chưa commit. Non-repeatable read: đọc lại cùng một dòng ra giá trị khác vì transaction khác đã sửa và commit. Phantom read: chạy lại cùng điều kiện thấy thêm/bớt dòng. Bốn mức chuẩn SQL: READ UNCOMMITTED, READ COMMITTED (chặn dirty read), REPEATABLE READ (chặn thêm non-repeatable), SERIALIZABLE (chặn mọi bất thường). Mặc định: PostgreSQL là READ COMMITTED, MySQL InnoDB là REPEATABLE READ.

## Giải thích sâu

| Mức | Dirty | Non-repeatable | Phantom |
|---|---|---|---|
| READ UNCOMMITTED | Có thể | Có thể | Có thể |
| READ COMMITTED | Không | Có thể | Có thể |
| REPEATABLE READ | Không | Không | Chuẩn cho phép; InnoDB và PG chặn với đọc snapshot |
| SERIALIZABLE | Không | Không | Không |

Thực tế khác chuẩn:

- PostgreSQL chấp nhận READ UNCOMMITTED nhưng chạy như READ COMMITTED; dirty read không bao giờ xảy ra nhờ MVCC.
- MySQL READ UNCOMMITTED thật sự cho dirty read.
- REPEATABLE READ của PG là snapshot isolation, không phantom; InnoDB dùng snapshot cho SELECT thường và next-key lock cho đọc có khoá.
- Bảng chuẩn không nhắc lost update và write skew, hai lỗi hay gặp nhất trong nghiệp vụ.

Phạm vi `SET TRANSACTION ISOLATION LEVEL`: chỉ cho transaction kế tiếp trong session (MySQL) hoặc transaction hiện tại (PG, phải gọi trước câu truy vấn đầu tiên). `SET SESSION ...` thì áp dụng cho cả session, nguy hiểm với connection pool vì connection trả về pool vẫn mang setting đó. Spring `@Transactional(isolation = ...)` tự đặt và khôi phục; `Isolation.DEFAULT` nghĩa là dùng mặc định của DB.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: vì sao nhiều hệ thống chạy READ COMMITTED trên MySQL? Ít gap lock hơn, ít deadlock hơn.
- Ý Senior: chọn isolation theo nghiệp vụ cụ thể, kết hợp khoá tường minh thay vì nâng cả hệ thống lên SERIALIZABLE.
- **Hiểu lầm thường gặp:** REPEATABLE READ thì an toàn với mọi race condition. Lost update và write skew vẫn xảy ra tuỳ DB.
