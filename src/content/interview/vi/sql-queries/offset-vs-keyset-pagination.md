---
title: "LIMIT và OFFSET dùng để làm gì? Vì sao OFFSET lớn chậm và thay bằng gì?"
level: mid
access: pro
order: 540
subtopic: query-tuning
tags: [pagination, performance, index]
posts: [database-phan-3, thiet-ke-rest-api-nang-cao, thiet-ke-rest-api-spring-boot]
related: [composite-index-leftmost-prefix, sql-logical-query-processing-order, slow-query-investigation-sql, rest-resource-design-stateless]
quiz:
  question: "Vì sao `LIMIT 20 OFFSET 100000` chậm, còn keyset `WHERE (created_at, id) < (?, ?) LIMIT 20` thì nhanh?"
  options:
    - "OFFSET đọc rồi bỏ 100.000 dòng; keyset seek index thẳng tới sau dòng cuối"
    - "OFFSET không bao giờ dùng được index, còn keyset thì dùng được"
    - "OFFSET khoá các dòng bị bỏ qua để giữ trang ổn định"
    - "Keyset được database cache sẵn mọi trang trong bộ nhớ"
  answer: 0
  why: "Với OFFSET, database vẫn phải đi qua n dòng đầu rồi bỏ đi, kể cả khi đi theo index, nên trang càng sâu càng chậm. Keyset lọc theo giá trị dòng cuối trang trước, mỗi trang chỉ là một lần seek."
  wrong:
    - "OFFSET vẫn đi theo index được. Chậm là vì nó phải đi qua đủ 100.000 entry rồi mới lấy 20 dòng."
    - "OFFSET không khoá gì cả, và trang cũng không ổn định: có dòng mới chèn vào là các trang bị xô lệch."
    - "Không có cache trang nào như vậy. Keyset nhanh vì mỗi trang chỉ là một lần seek trên index."
---

## Trả lời ngắn

`OFFSET 100000` bắt database đọc rồi bỏ 100.000 dòng. Keyset lọc từ dòng cuối trang trước, `WHERE (created_at, id) < (?, ?)`, nên mỗi trang chỉ một lần tìm index.

```mermaid
flowchart TD
  O["OFFSET 100000<br/>LIMIT 20"] --> R["Đọc 100.020 dòng<br/>vứt 100.000"]
  K["Keyset: lọc sau<br/>dòng cuối, LIMIT 20"] --> S["Một lần seek index<br/>đọc 20 dòng"]
```



**3 ý phải nói:**

1. OFFSET càng sâu càng chậm.
2. Keyset lọc theo dòng cuối trang trước.
3. Luôn thêm `id` cho thứ tự duy nhất.

## 1. `OFFSET 100000` đọc 100.020 dòng để trả 20

`LIMIT` là số dòng trả về, `OFFSET` là số dòng bỏ qua. Mỗi trang 20 dòng thì trang 5001 phải bỏ qua 5.000 × 20 = 100.000 dòng, và database vẫn đi qua từng dòng trong số đó.

```sql
-- Offset: trang 5001 đọc 100.020 dòng
SELECT id, title FROM post ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET 100000;
-- Keyset: luôn đọc khoảng 20 dòng
SELECT id, title FROM post WHERE (created_at, id) < (:lastAt, :lastId)
ORDER BY created_at DESC, id DESC LIMIT 20;
```

Câu keyset cần index `(created_at DESC, id DESC)` để nhảy thẳng tới sau dòng cuối của trang trước.

## 2. Dòng mới chèn vào làm OFFSET lặp bài

Người dùng vừa đọc xong trang 1 thì có một bài mới đăng. Mọi bài lùi xuống một chỗ, nên bài cuối trang 1 hiện lại ở đầu trang 2. Keyset tránh được lỗi này vì nó bắt đầu từ một dòng cụ thể. Đổi lại, keyset chỉ đi tới trang trước hoặc trang sau, không nhảy tới trang 37 được.

## 3. Keyset cho API, OFFSET cho trang quản trị

Với API và danh sách cuộn vô hạn, nên chọn keyset. Server gói `created_at,id` của dòng cuối thành một cursor base64, client gửi lại cursor đó để lấy trang kế. Spring Data có sẵn `ScrollPosition` và `Window`.

Trang quản trị cần số trang thì dùng `OFFSET`, kèm giới hạn số trang tối đa.

## Câu hỏi nối tiếp

- **Vì sao phải thêm `id`?** Nhiều dòng cùng `created_at` thì thứ tự không duy nhất, trang có thể lặp hoặc sót.
- **Có index thì OFFSET có nhanh không?** Chỉ khỏi sắp xếp; vẫn phải đi qua mọi dòng bị bỏ.
- **Bẫy:** Base64 không bảo vệ được cursor, client giải ra và sửa được. Vẫn phải kiểm quyền ở mỗi request; muốn phát hiện cursor bị sửa thì ký thêm HMAC.
