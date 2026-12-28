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

Check-then-act là kiểm rồi mới làm, hai bước tách rời. Hai request đồng thời cùng thấy "chưa có" rồi cùng tạo. Hãy để database kiểm và ghi trong một câu lệnh.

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

1. Request khác chen được vào giữa hai bước.
2. Dùng unique constraint kèm upsert.
3. `@Transactional` hay `synchronized` không sửa được.

## 1. Hai request đăng ký cùng email tạo hai khách hàng

Người dùng bấm "Đăng ký" hai lần liền, hai request vào hai instance khác nhau:

```text
A: SELECT email = x  → chưa có
B: SELECT email = x  → chưa có
A: INSERT x;  B: INSERT x  → trùng
```

Lúc B đọc, A chưa ghi gì, nên câu trả lời "chưa có" là đúng. Tới lúc B ghi thì nó đã cũ. Chạy thử một mình trên máy dev gần như không bao giờ gặp lỗi này.

## 2. Get-or-create bằng `ON CONFLICT DO NOTHING`

```sql
INSERT INTO customer(email, name) VALUES (?, ?)
ON CONFLICT (email) DO NOTHING;        -- PostgreSQL
SELECT id FROM customer WHERE email = ?;
```

Cột `email` phải có unique constraint, thiếu nó thì câu trên báo lỗi. Hai `INSERT` cùng tới thì một bên ghi được, bên kia chờ bên đầu commit rồi bỏ qua. Ở READ COMMITTED, mức mặc định, câu `SELECT` sau đó thấy dòng vừa commit nên cả hai nhận cùng một `id`. Vẫn có thể kiểm trước trong code để báo lỗi dễ hiểu, nhưng việc chặn trùng do constraint lo.

## 3. Vì sao `@Transactional`, `synchronized` và `FOR UPDATE` không chặn được

Ở isolation mặc định, hai transaction không thấy dòng chưa commit của nhau, nên bọc `@Transactional` thì cả hai vẫn đọc ra trống. `synchronized` chỉ khoá trong một JVM, chạy 3 instance là vô hiệu. `SELECT ... FOR UPDATE` khoá dòng đã tồn tại, mà email này chưa có dòng nào.

## Câu hỏi nối tiếp

- **Trừ số ghế hay hàng tồn thì sao?** `UPDATE ... SET n = n - 1 WHERE id = ? AND n > 0`; 0 dòng được sửa là đã hết.
- **Client gửi lại request?** Thêm idempotency key, mã giúp server nhận ra request đã xử lý.
- **Bẫy:** Có unique constraint mà vẫn `SELECT` rồi `INSERT` thì hết trùng, nhưng request thua nhận lỗi unique và người dùng thấy 500 nếu code không bắt.
