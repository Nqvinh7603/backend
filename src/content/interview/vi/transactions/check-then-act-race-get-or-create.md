---
title: "Check-then-act là gì? Hai request cùng \"nếu chưa có thì tạo\" một bản ghi, làm sao không bị trùng?"
level: mid
access: pro
order: 310
subtopic: concurrency-control
tags: [race-condition, unique-constraint, upsert]
posts: [dat-ve-may-bay-giu-ghe-dong-thoi, transaction-isolation-locking, xu-ly-loi-spring-boot]
related: [concurrent-seat-booking-no-double-sell, database-deadlock-prevention, lost-update-write-skew-serializable]
quiz:
  question: "PostgreSQL: hai request cùng `SELECT` thấy email chưa có rồi `INSERT`, app chạy 3 instance. Cách nào chặn trùng chắc chắn?"
  options:
    - "Bọc SELECT rồi INSERT trong cùng một `@Transactional`"
    - "Đánh dấu method tạo user là `synchronized`"
    - "`SELECT ... FOR UPDATE` theo email trước khi INSERT"
    - "Unique constraint trên email + upsert `ON CONFLICT DO NOTHING`"
  answer: 3
  why: "Unique constraint để database kiểm và ghi trong một thao tác nguyên tử, nên chỉ một bên thắng. Transaction không làm SELECT-rồi-INSERT thành nguyên tử, `FOR UPDATE` không có dòng nào để khoá, `synchronized` chỉ khoá trong một JVM."
---

## Trả lời ngắn

**Check-then-act** (`if (!exists) insert`, `if (seats > 0) seats--`) là **hai bước tách rời**: đồng thời thì cả hai request cùng thấy điều kiện đúng, dẫn tới tạo trùng hoặc bán quá. Sửa bằng cách để **database kiểm tra và hành động trong một thao tác nguyên tử**.

```mermaid
flowchart TD
  A["Request A và B cùng<br/>get-or-create email"] --> I["INSERT ... ON CONFLICT DO NOTHING"]
  I --> U{"Unique constraint"}
  U -->|"một bên thắng"| W["Tạo bản ghi"]
  U -->|"bên còn lại"| S["Bỏ qua, không trùng"]
  W --> R["SELECT id theo email"]
  S --> R
```

**3 ý phải nói:**

1. Check-then-act tách rời thì **race khi đồng thời**: cả hai cùng thấy "chưa có" rồi cùng INSERT.
2. Để **DB làm nguyên tử**: **unique constraint + upsert** (`ON CONFLICT` / `ON DUPLICATE KEY`), bộ đếm thì **UPDATE có điều kiện** và xem số dòng; **unique là chốt chặn cuối**.
3. **Không sửa được**: SELECT rồi INSERT trong `@Transactional`, `FOR UPDATE` dòng chưa tồn tại, `synchronized` trong JVM khi chạy nhiều instance.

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

## Câu hỏi nối tiếp

- **Ràng buộc không biểu diễn bằng unique được, như khoảng thời gian không chồng nhau?** PostgreSQL có exclusion constraint (`EXCLUDE USING gist`); nếu không thì khoá một dòng cha chung.
- **Client retry tạo bản ghi thứ hai?** Thêm idempotency key cho request.
- **SERIALIZABLE có sửa được không?** Có, nhưng phải retry khi bị huỷ; upsert đơn giản và rẻ hơn.
- **Bẫy:** "Bọc trong transaction là hết race." Transaction cô lập chứ không tuần tự hoá logic đọc-rồi-ghi.
