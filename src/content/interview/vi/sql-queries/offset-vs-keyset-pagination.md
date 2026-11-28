---
title: "Vì sao OFFSET lớn chậm và thay bằng gì?"
level: mid
access: free
order: 440
tags: [pagination, performance, index]
posts: [database-phan-3]
related: [composite-index-leftmost-prefix, sql-logical-query-processing-order, slow-query-investigation-sql]
---

## Trả lời ngắn

`LIMIT 20 OFFSET 100000` buộc database **đọc rồi vứt** 100.000 dòng trước khi trả 20 dòng, nên trang càng sâu càng chậm. Thay bằng **keyset pagination** (phân trang theo khoá): nhớ giá trị sắp xếp của dòng cuối trang trước, lọc `WHERE (created_at, id) < (?, ?)` với index phù hợp. Mỗi trang chỉ là **một lần seek index**.

## 1. Hai cách viết khác nhau thế nào?

```sql
-- Offset: trang 5000 đọc 100.020 dòng
SELECT id, title FROM post ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET 100000;

-- Keyset: luôn đọc ~20 entry index
CREATE INDEX ON post (created_at DESC, id DESC);
SELECT id, title FROM post
WHERE (created_at, id) < (:lastCreatedAt, :lastId)
ORDER BY created_at DESC, id DESC LIMIT 20;
```

PostgreSQL dùng index thẳng cho `(a, b) < (x, y)`. MySQL 8 hỗ trợ nhưng đôi khi cần viết tách `a < x OR (a = x AND b < y)`.

## 2. So sánh?

| Tiêu chí | Offset | Keyset |
|---|---|---|
| Trang sâu | Chậm dần | Ổn định |
| Nhảy tới trang N | Có | Không, chỉ trước/sau |
| Dữ liệu chèn/xoá giữa chừng | Lặp hoặc sót dòng | Ổn định |
| Cột phân định duy nhất | Nên có | Bắt buộc |

## 3. Dùng trong sản phẩm thế nào?

- **API, cuộn vô hạn**: keyset, trả **cursor** mã hoá (base64 của `created_at,id`) thay vì số trang. Spring Data có `ScrollPosition` / `Window`.
- **Trang quản trị cần số trang**: giới hạn số trang tối đa, hoặc **deferred join**: lấy `id` bằng covering index với offset, rồi join lấy cột đầy đủ.
- **Tổng số trang**: `COUNT(*)` cũng đắt; hiện "khoảng" hoặc bỏ.

## Tóm tắt

- `OFFSET n` đọc và bỏ n dòng; chậm tuyến tính.
- Keyset lọc theo giá trị dòng cuối, mỗi trang một lần seek.
- Luôn thêm `id` làm tiebreaker.
- Cần số trang: giới hạn độ sâu hoặc deferred join.

## Câu hỏi nối tiếp

- **Sắp xếp theo cột không duy nhất thì sao?** Thêm `id` vào cả `ORDER BY`, index và điều kiện.
- **Elasticsearch làm gì tương tự?** `search_after`, cùng ý tưởng.
- **Bẫy:** "Có index thì OFFSET nhanh." Index chỉ giúp khỏi sort; vẫn phải đi qua mọi entry bị bỏ.
