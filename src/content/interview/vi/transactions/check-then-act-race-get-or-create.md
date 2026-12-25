---
title: "Check-then-act là gì? Hai request cùng \"nếu chưa có thì tạo\" một bản ghi, làm sao không bị trùng?"
level: mid
access: pro
order: 310
subtopic: concurrency-control
tier: extended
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
  wrong:
    - "Ở isolation mặc định, hai transaction không thấy dòng chưa commit của nhau, nên cả hai SELECT thấy trống rồi cùng INSERT."
    - "`synchronized` chỉ khoá trong một JVM. Hai request rơi vào hai instance khác nhau vẫn chạy song song."
    - "`FOR UPDATE` chỉ khoá dòng đã tồn tại. Email chưa có thì không có dòng nào để khoá, cả hai cùng đi tiếp."
---

## Trả lời ngắn

**Check-then-act** ("kiểm rồi mới làm") gồm **hai bước tách rời**, nên hai request đồng thời cùng thấy "chưa có" và tạo trùng. Để **database kiểm và ghi trong một thao tác**.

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

1. Hai bước tách rời thì đồng thời sẽ cùng thấy "chưa có".
2. Dùng **unique constraint + upsert**.
3. `@Transactional` hay `synchronized` không sửa được.

## 1. Race xảy ra thế nào?

Giống hai người cùng nhìn bảng thấy chỗ trống rồi cùng ngồi xuống: cả hai đều "thấy đúng", nhưng cộng lại thì sai.

```text
A: SELECT email = x  → chưa có
B: SELECT email = x  → chưa có
A: INSERT x;  B: INSERT x  → trùng
```

## 2. Viết get-or-create đúng thế nào?

```sql
INSERT INTO customer(email, name) VALUES (?, ?)
ON CONFLICT (email) DO NOTHING;        -- PostgreSQL
SELECT id FROM customer WHERE email = ?;
```

**Unique constraint là chốt chặn thật sự**: database tự đảm bảo chỉ một bên thắng. Kiểm tra trong code chỉ để báo lỗi đẹp hơn.

## 3. Những cách nào sai?

- **SELECT rồi INSERT trong `@Transactional`**: transaction không gộp hai bước thành một.
- **`synchronized`**: chỉ khoá trong một JVM, vô dụng khi chạy nhiều instance.
- **`FOR UPDATE` dòng chưa tồn tại**: không có dòng nào để khoá.

## Câu hỏi nối tiếp

- **Counter (còn ghế, còn hàng) thì sao?** `UPDATE ... SET n = n - 1 WHERE id = ? AND n > 0`, 0 dòng là hết.
- **Client gửi lại request?** Thêm idempotency key (mã chống làm hai lần).
- **Bẫy:** "Bọc trong transaction là hết race." Transaction không biến đọc-rồi-ghi thành một bước.
