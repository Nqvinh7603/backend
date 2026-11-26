---
title: "Phân trang API: offset và cursor khác nhau thế nào, khi nào dùng cái nào?"
level: mid
access: pro
order: 100
tags: [pagination, rest, sql, performance]
posts: [thiet-ke-rest-api-nang-cao, thiet-ke-rest-api-spring-boot]
related: [rest-resource-design-stateless, http-caching-cache-control-etag]
---

## Trả lời ngắn

Offset (`?page=5&size=20` → `LIMIT 20 OFFSET 100`) đơn giản, nhảy trang tuỳ ý, nhưng database phải đọc rồi bỏ qua mọi dòng trước offset nên càng về sau càng chậm, và dữ liệu chèn/xoá giữa hai lần gọi làm trùng hoặc sót dòng. Cursor (keyset) nhớ giá trị sort của dòng cuối (`WHERE (created_at, id) < (?, ?)`) nên luôn đi thẳng qua index, ổn định khi dữ liệu thay đổi, nhưng không nhảy trang được. Dùng offset cho bảng admin nhỏ, cursor cho feed, danh sách lớn, infinite scroll, export.

## Giải thích sâu

### Điều kiện để cursor đúng
- **Thứ tự sort toàn phần và duy nhất**: thêm cột tie-breaker (`id`) — chỉ `created_at` thì hai dòng trùng thời điểm có thể bị sót.
- **Index khớp sort**: `INDEX (created_at DESC, id DESC)`, cộng các cột filter đứng trước.
- **Cursor opaque**: encode base64 `{createdAt, id}` (có thể ký HMAC), để client không tự chế và bạn đổi cách sort mà không vỡ hợp đồng.

```sql
SELECT id, title, created_at FROM posts
WHERE (created_at, id) < (:lastCreatedAt, :lastId)
ORDER BY created_at DESC, id DESC
LIMIT 21; -- lấy dư 1 để biết còn trang sau
```

### Cứu offset bằng deferred join
```sql
SELECT p.* FROM posts p
JOIN (SELECT id FROM posts ORDER BY created_at DESC LIMIT 20 OFFSET 100000) t USING (id);
```
Subquery chỉ quét covering index (nhẹ), rồi mới lấy dòng đầy đủ cho 20 id. Không giúp khi không có index phù hợp cho sort/filter, hoặc khi offset nhỏ sẵn.

### Chi tiết hợp đồng
- Ghi rõ page bắt đầu từ 0 hay 1 (Spring Data `Pageable` mặc định 0) — lệch một là bug kinh điển giữa frontend và backend.
- Giới hạn `size` (vd tối đa 100).
- **Whitelist field sort**: map `sort=price` sang cột cụ thể; nhận tên cột tuỳ ý gây SQL injection (với `ORDER BY` nối chuỗi) hoặc sort theo cột không index làm sập DB.
- `COUNT(*)` tổng số trên bảng lớn rất đắt — cân nhắc bỏ `totalElements`, dùng `Slice` thay `Page`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: cursor có quay lại trang trước được không? Có, lưu cả cursor đầu, đảo chiều so sánh và sort.
- Senior: đo bằng `EXPLAIN ANALYZE` — offset 100k đọc 100k dòng, keyset đọc đúng 21.
- **Hiểu lầm thường gặp:** offset chỉ có vấn đề hiệu năng. Vấn đề đúng đắn (trùng/sót khi dữ liệu thay đổi) thường nghiêm trọng hơn với feed thời gian thực.
