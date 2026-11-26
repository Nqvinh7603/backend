---
title: "Check-then-act là gì? Hai request cùng \"nếu chưa có thì tạo\" một bản ghi, làm sao không bị trùng?"
level: mid
access: pro
order: 120
tags: [race-condition, unique-constraint, upsert]
posts: [dat-ve-may-bay-giu-ghe-dong-thoi, transaction-isolation-locking, xu-ly-loi-spring-boot]
related: [concurrent-seat-booking-no-double-sell, database-deadlock-prevention, lost-update-write-skew-serializable]
---

## Trả lời ngắn

Check-then-act là mẫu "kiểm tra điều kiện rồi hành động" (`if (!exists) insert`, `if (seats > 0) seats--`) chạy thành hai bước tách rời. Khi đồng thời, cả hai request cùng thấy điều kiện đúng trước khi bên nào kịp hành động, nên tạo trùng hoặc bán quá. Cách sửa là để database thực hiện kiểm tra và hành động trong một thao tác nguyên tử: unique constraint + upsert, hoặc UPDATE có điều kiện.

## Giải thích sâu

Get-or-create đúng:

```sql
-- PostgreSQL
INSERT INTO customer(email, name) VALUES (?, ?)
ON CONFLICT (email) DO NOTHING;
SELECT id FROM customer WHERE email = ?;
-- MySQL: INSERT ... ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)
```

Hoặc trong code: thử INSERT, bắt `DataIntegrityViolationException` (unique violation) rồi SELECT lại. Unique constraint là chốt chặn duy nhất thực sự đúng; mọi kiểm tra ở tầng app chỉ là tối ưu.

Các cách sai:

- `SELECT` rồi `INSERT` trong `@Transactional`: transaction không tự biến hai bước thành nguyên tử ở READ COMMITTED/REPEATABLE READ.
- `SELECT ... FOR UPDATE` dòng chưa tồn tại: không có gì để khoá ở PostgreSQL; ở MySQL thì gap lock và dễ deadlock khi cả hai cùng INSERT.
- `synchronized` hay lock trong JVM: không có tác dụng khi chạy nhiều instance.

Với bộ đếm, gộp kiểm tra vào câu ghi: `UPDATE flight SET available = available - 1 WHERE id = ? AND available > 0`, rồi kiểm tra số dòng bị ảnh hưởng.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: ràng buộc phức tạp không biểu diễn bằng unique được (khoảng thời gian không chồng nhau)? PostgreSQL có exclusion constraint (`EXCLUDE USING gist`); nếu không thì khoá một dòng cha chung.
- Ý Senior: kết hợp idempotency key để request retry của client không tạo bản ghi thứ hai.
- **Hiểu lầm thường gặp:** bọc trong transaction là hết race condition. Transaction cô lập chứ không tuần tự hoá logic đọc-rồi-ghi.
