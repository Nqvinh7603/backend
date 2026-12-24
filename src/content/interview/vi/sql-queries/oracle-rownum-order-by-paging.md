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
    - "Câu này hợp lệ và chạy êm, nên lỗi hay lọt tới production."
---

## Trả lời ngắn

`ROWNUM` **đánh số lúc lấy dòng ra, trước `ORDER BY`**. Câu trên cắt 10 dòng nào đó rồi mới sắp xếp. Từ Oracle 12c, viết **`ORDER BY … FETCH FIRST 10 ROWS ONLY`**.

| | `ROWNUM` trong cùng câu | `FETCH FIRST` |
|---|---|---|
| Bước 1 | Lấy 10 dòng gặp trước | Sắp xếp |
| Bước 2 | Sắp xếp 10 dòng đó | Lấy 10 dòng đầu |
| Kết quả | 10 đơn nào đó | 10 đơn mới nhất |

**3 ý phải nói:**

1. `ROWNUM` chạy trước `ORDER BY`.
2. Sắp xếp trong subquery, cắt ở ngoài.
3. 12c trở lên: `OFFSET … FETCH NEXT`.

## 1. Vì sao `ROWNUM > 10` không ra dòng nào?

Dòng đầu tiên nhận số 1, không qua `> 10` nên bị bỏ. Dòng kế lại nhận số 1. Không dòng nào tới được số 11.

```sql
SELECT * FROM orders WHERE ROWNUM > 10;   -- luôn 0 dòng
```

## 2. Viết đúng thế nào?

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

Thêm `id` vào `ORDER BY` để hai đơn cùng giờ không nhảy qua lại giữa hai trang.

## 3. Spring Data có lo giúp không?

Có. Với `Pageable`, Hibernate tự sinh `offset ? rows fetch next ? rows only`. Câu viết tay trong MyBatis, view hay báo cáo thì bạn phải tự viết đúng.

## Câu hỏi nối tiếp

- **Trang 5.000 chậm?** `OFFSET` vẫn đi qua mọi dòng bị bỏ. Đổi sang [keyset](https://steelreed.com/interview/sql-queries/offset-vs-keyset-pagination/): nhớ `created_at`, `id` của dòng cuối.
- **Lấy cả các đơn bằng giá trị với đơn thứ 10?** `FETCH FIRST 10 ROWS WITH TIES`, và phải có `ORDER BY`.
- **Bẫy:** ghép `OFFSET` với `FOR UPDATE` để chia việc cho nhiều worker. Oracle không cho phép; dùng `FOR UPDATE SKIP LOCKED`.
