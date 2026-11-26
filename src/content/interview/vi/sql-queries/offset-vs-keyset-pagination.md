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

`LIMIT 20 OFFSET 100000` buộc database đọc và vứt bỏ 100.000 dòng trước khi trả 20 dòng, nên trang càng sâu càng chậm tuyến tính. Thay bằng keyset (seek) pagination: ghi nhớ giá trị sắp xếp của dòng cuối trang trước và lọc `WHERE (created_at, id) < (?, ?)` với index phù hợp — mỗi trang chỉ là một lần index seek, thời gian gần như không đổi.

## Giải thích sâu

```sql
-- Offset: trang 5000 đọc 100.020 dòng
SELECT id, title FROM post ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET 100000;

-- Keyset: luôn đọc ~20 entry index
CREATE INDEX ON post (created_at DESC, id DESC);
SELECT id, title FROM post
WHERE (created_at, id) < (:lastCreatedAt, :lastId)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

Row value comparison `(a, b) < (x, y)` được PostgreSQL dùng index trực tiếp; MySQL 8 hỗ trợ nhưng đôi khi cần viết tách `a < x OR (a = x AND b < y)`.

| | Offset | Keyset |
|---|---|---|
| Hiệu năng trang sâu | Tệ dần | Ổn định |
| Nhảy tới trang N | Có | Không (chỉ trước/sau) |
| Dữ liệu chèn/xoá giữa chừng | Lặp hoặc bỏ sót dòng | Ổn định |
| Cần cột phân định duy nhất | Nên có | Bắt buộc |

Kết hợp thực tế:

- API/infinite scroll: keyset, trả cursor mã hoá (base64 của `created_at,id`) thay vì số trang. Spring Data có `ScrollPosition`/`Window` cho keyset.
- Trang quản trị cần số trang: giới hạn số trang tối đa, hoặc **deferred join** — lấy `id` bằng covering index với offset rồi join lấy cột đầy đủ.
- `COUNT(*)` tổng số trang cũng tốn kém; hiển thị "khoảng" hoặc bỏ đi.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nhắc vấn đề lặp/bỏ sót dòng khi dữ liệu thay đổi giữa các trang của offset.
- Hỏi tiếp: "Sắp xếp theo cột không duy nhất?" → luôn thêm `id` làm tiebreaker.
- Elasticsearch có `search_after` cùng ý tưởng.
- **Hiểu lầm thường gặp:** "có index thì OFFSET nhanh" — index giúp tránh sort, nhưng vẫn phải duyệt qua mọi entry bị bỏ.
