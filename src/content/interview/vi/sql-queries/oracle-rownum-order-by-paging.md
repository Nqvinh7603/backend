---
title: "Lấy 10 đơn mới nhất trong Oracle: vì sao `ROWNUM <= 10` kèm `ORDER BY` ra sai, và phân trang viết thế nào?"
level: junior
access: pro
order: 720
subtopic: oracle
tags: [oracle, pagination, sql-basics]
posts: [database-phan-2, database]
related: [offset-vs-keyset-pagination, sql-logical-query-processing-order, oracle-empty-string-is-null]
quiz:
  question: "`SELECT * FROM orders WHERE ROWNUM <= 10 ORDER BY created_at DESC` trả về gì trong Oracle?"
  options:
    - "10 đơn mới nhất, xếp từ mới đến cũ"
    - "10 đơn nào đó, rồi xếp 10 đơn ấy từ mới đến cũ"
    - "10 đơn cũ nhất, xếp từ mới đến cũ"
    - "Báo lỗi, vì `ROWNUM` không đi cùng `ORDER BY`"
  answer: 1
  why: "`ROWNUM` được gán lúc dòng vừa lấy ra, trước `ORDER BY`. Câu này nhặt 10 dòng gặp trước rồi mới sắp xếp. Sắp xếp trong subquery, hoặc dùng `FETCH FIRST 10 ROWS ONLY`."
  wrong:
    - "Muốn vậy phải sắp xếp trước rồi mới cắt. Ở đây `WHERE ROWNUM <= 10` chạy trước `ORDER BY`."
    - "Không có gì bảo đảm là cũ nhất. Database lấy 10 dòng gặp trước theo cách đọc nó chọn."
    - "Câu này hợp lệ và không báo lỗi, nên kết quả sai dễ lọt tới production."
---

## Trả lời ngắn

`ROWNUM` đánh số lúc lấy dòng ra, trước `ORDER BY`, nên câu trên lấy 10 dòng nào đó rồi mới sắp xếp. Từ Oracle 12c, viết `ORDER BY … FETCH FIRST 10 ROWS ONLY`.

| | `ROWNUM` trong cùng câu | `FETCH FIRST` |
|---|---|---|
| Bước 1 | Lấy 10 dòng gặp trước | Sắp xếp |
| Bước 2 | Sắp xếp 10 dòng đó | Lấy 10 dòng đầu |
| Kết quả | 10 đơn nào đó | 10 đơn mới nhất |

**3 ý phải nói:**

1. `ROWNUM` chạy trước `ORDER BY`.
2. Sắp xếp trong subquery, cắt ở ngoài.
3. 12c trở lên: `OFFSET … FETCH NEXT`.

## 1. `ROWNUM > 10` luôn trả về 0 dòng

Dù bảng có một triệu đơn, câu này vẫn không ra dòng nào:

```sql
SELECT * FROM orders WHERE ROWNUM > 10;   -- luôn 0 dòng
```

Oracle đánh số từng dòng ngay lúc lấy ra. Dòng đầu nhận số 1, không thoả `> 10` nên bị bỏ, và dòng kế tiếp lại nhận số 1. Không dòng nào tới được số 11.

`ROWNUM <= 10` kèm `ORDER BY` sai cũng vì cách đánh số này: Oracle ngừng lấy khi đủ 10 dòng gặp trước, rồi mới sắp xếp 10 dòng đó.

## 2. Phân trang bằng `OFFSET … FETCH` hoặc subquery

```sql
-- 12c trở lên: trang 3, mỗi trang 10 dòng
SELECT * FROM orders
ORDER BY created_at DESC, id DESC
OFFSET 20 ROWS FETCH NEXT 10 ROWS ONLY;

-- Bản cũ hơn
SELECT * FROM (
  SELECT t.*, ROWNUM AS rn
  FROM (SELECT * FROM orders ORDER BY created_at DESC, id DESC) t
  WHERE ROWNUM <= 30
) WHERE rn > 20;
```

Ở bản cũ, subquery trong cùng sắp xếp trước, `ROWNUM` bên ngoài mới đánh số theo đúng thứ tự. Thêm `id` vào `ORDER BY` để hai đơn cùng giờ không đổi chỗ giữa hai trang.

## 3. Hibernate tự sinh câu phân trang, SQL viết tay thì không

Truyền `Pageable` vào repository của Spring Data JPA thì Hibernate sinh `offset ? rows fetch next ? rows only`. SQL viết tay trong MyBatis, view hay báo cáo thì phải tự viết đúng, nên tìm `ROWNUM` ở đó trước.

## Câu hỏi nối tiếp

- **Trang 5.000 chậm?** `OFFSET` vẫn đi qua mọi dòng bị bỏ. Đổi sang [keyset](https://steelreed.com/interview/sql-queries/offset-vs-keyset-pagination/): nhớ `created_at`, `id` của dòng cuối.
- **Lấy cả các đơn bằng giá trị với đơn thứ 10?** `FETCH FIRST 10 ROWS WITH TIES`, và phải có `ORDER BY`.
- **Bẫy:** Ghép `OFFSET` với `FOR UPDATE` để chia việc cho nhiều worker thì Oracle báo lỗi. Dùng `FOR UPDATE SKIP LOCKED`.
