---
title: "Check-then-act là gì? Hai request cùng \"nếu chưa có thì tạo\" một bản ghi, làm sao không bị trùng?"
level: mid
access: pro
order: 330
subtopic: concurrency-control
tags: [race-condition, unique-constraint, upsert]
posts: [dat-ve-may-bay-giu-ghe-dong-thoi, transaction-isolation-locking, xu-ly-loi-spring-boot]
related: [concurrent-seat-booking-no-double-sell, database-deadlock-prevention, lost-update-write-skew-serializable]
---

## Trả lời ngắn

**Check-then-act** là mẫu "kiểm tra rồi hành động" (`if (!exists) insert`, `if (seats > 0) seats--`) chạy thành **hai bước tách rời**. Đồng thời thì cả hai request cùng thấy điều kiện đúng trước khi bên nào kịp hành động: tạo trùng hoặc bán quá. Sửa bằng cách để **database kiểm tra và hành động trong một thao tác nguyên tử**: unique constraint + upsert, hoặc UPDATE có điều kiện.

## 1. Race xảy ra thế nào?

```text
Request A: SELECT ... email = x   → không có
Request B: SELECT ... email = x   → không có
Request A: INSERT email = x
Request B: INSERT email = x       → trùng (nếu không có unique)
```

## 2. Get-or-create viết đúng thế nào?

```sql
-- PostgreSQL
INSERT INTO customer(email, name) VALUES (?, ?)
ON CONFLICT (email) DO NOTHING;
SELECT id FROM customer WHERE email = ?;
-- MySQL: INSERT ... ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)
```

Hoặc trong code: thử INSERT, bắt `DataIntegrityViolationException` rồi SELECT lại. **Unique constraint là chốt chặn duy nhất thật sự đúng**; kiểm tra ở tầng app chỉ là tối ưu.

## 3. Những cách nào sai?

- **SELECT rồi INSERT trong `@Transactional`**: transaction không biến hai bước thành nguyên tử ở READ COMMITTED/REPEATABLE READ.
- **`SELECT ... FOR UPDATE` dòng chưa tồn tại**: PostgreSQL không có gì để khoá; MySQL dùng gap lock và dễ deadlock khi cả hai cùng INSERT.
- **`synchronized` trong JVM**: vô dụng khi chạy nhiều instance.

## 4. Bộ đếm thì sao?

Gộp kiểm tra vào câu ghi, rồi xem số dòng bị ảnh hưởng:

```sql
UPDATE flight SET available = available - 1
WHERE id = ? AND available > 0;   -- 0 dòng = hết chỗ
```

## Tóm tắt

- Check-then-act tách rời thì race khi đồng thời.
- Để DB làm nguyên tử: unique + upsert, UPDATE có điều kiện.
- Unique constraint là chốt chặn cuối.
- Transaction và lock trong JVM không sửa được.

## Câu hỏi nối tiếp

- **Ràng buộc không biểu diễn bằng unique được, như khoảng thời gian không chồng nhau?** PostgreSQL có exclusion constraint (`EXCLUDE USING gist`); nếu không thì khoá một dòng cha chung.
- **Client retry tạo bản ghi thứ hai?** Thêm idempotency key cho request.
- **SERIALIZABLE có sửa được không?** Có, nhưng phải retry khi bị huỷ; upsert đơn giản và rẻ hơn.
- **Bẫy:** "Bọc trong transaction là hết race." Transaction cô lập chứ không tuần tự hoá logic đọc-rồi-ghi.
