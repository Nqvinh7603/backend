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
  why: "Với OFFSET, database vẫn phải đi qua n dòng đầu rồi vứt, kể cả khi đi theo index, nên trang càng sâu càng chậm. Keyset lọc theo giá trị dòng cuối trang trước, mỗi trang chỉ là một lần seek."
  wrong:
    - "OFFSET vẫn đi theo index được. Chậm là vì nó phải đi qua đủ 100.000 entry rồi mới lấy 20 dòng."
    - "OFFSET không khoá gì cả, và trang cũng không ổn định: có dòng mới chèn vào là các trang bị xô lệch."
    - "Không có cache trang nào như vậy. Keyset nhanh vì mỗi trang chỉ là một lần seek trên index."
---

## Trả lời ngắn

`OFFSET 100000` buộc database **đọc rồi vứt** 100.000 dòng trước khi trả kết quả. **Keyset** nhớ dòng cuối trang trước, lọc `WHERE (created_at, id) < (?, ?)`: mỗi trang **một lần tìm index**.

```mermaid
flowchart TD
  O["OFFSET 100000<br/>LIMIT 20"] --> R["Đọc 100.020 dòng<br/>vứt 100.000"]
  K["Keyset: lọc sau<br/>dòng cuối, LIMIT 20"] --> S["Một lần seek index<br/>đọc 20 dòng"]
```



**3 ý phải nói:**

1. OFFSET càng sâu càng chậm.
2. Keyset lọc theo dòng cuối trang trước.
3. Luôn thêm `id` cho thứ tự duy nhất.

## 1. Hai cách khác nhau thế nào?

Giống đọc sách: OFFSET là đếm lại từ trang 1 mỗi lần tìm chỗ đang đọc; keyset là kẹp bookmark rồi mở thẳng tới đó.

```sql
-- Offset: trang 5000 đọc 100.020 dòng
SELECT id, title FROM post ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET 100000;
-- Keyset: luôn đọc khoảng 20 dòng
SELECT id, title FROM post WHERE (created_at, id) < (:lastAt, :lastId)
ORDER BY created_at DESC, id DESC LIMIT 20;
```

Cần index `(created_at DESC, id DESC)`.

## 2. So sánh?

| | Offset | Keyset |
|---|---|---|
| Trang sâu | chậm dần | ổn định |
| Nhảy tới trang N | được | chỉ trước/sau |
| Dữ liệu thêm giữa chừng | lặp hoặc sót dòng | ổn định |

## 3. Dùng trong sản phẩm thế nào?

- **API, cuộn vô hạn**: keyset, trả cho client một **cursor** mã hoá (base64 của `created_at,id`). Spring Data có `ScrollPosition` / `Window`.
- **Trang quản trị cần số trang**: dùng offset nhưng giới hạn số trang tối đa.

## Câu hỏi nối tiếp

- **Vì sao phải thêm `id`?** Nhiều dòng cùng `created_at` thì thứ tự không duy nhất, trang có thể lặp hoặc sót.
- **Có index thì OFFSET có nhanh không?** Chỉ khỏi sắp xếp; vẫn phải đi qua mọi dòng bị bỏ.
- **Bẫy:** "Cursor cho client đọc được là tiện." Nên mã hoá để client không tự chế và bạn đổi cách sắp xếp mà không vỡ API.
