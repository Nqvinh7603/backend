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

**Offset** (`?page=5&size=20` → `LIMIT 20 OFFSET 100`) đơn giản, nhảy trang tuỳ ý, nhưng DB phải **đọc rồi bỏ** mọi dòng trước offset nên càng về sau càng chậm, và dữ liệu chèn/xoá giữa hai lần gọi làm **trùng hoặc sót dòng**. **Cursor** (keyset) nhớ giá trị sort của dòng cuối nên luôn đi thẳng qua index, ổn định khi dữ liệu đổi, nhưng **không nhảy trang được**. Offset cho bảng admin nhỏ; cursor cho feed, danh sách lớn, infinite scroll, export.

## 1. Cursor đúng cần điều kiện gì?

- **Sort toàn phần và duy nhất**: thêm cột phụ `id`; chỉ `created_at` thì hai dòng trùng thời điểm có thể bị sót.
- **Index khớp sort**: `INDEX (created_at DESC, id DESC)`, các cột filter đứng trước.
- **Cursor opaque** (client không đọc được): base64 `{createdAt, id}`, có thể ký HMAC, để client không tự chế và bạn đổi cách sort mà không vỡ hợp đồng.

```sql
SELECT id, title, created_at FROM posts
WHERE (created_at, id) < (:lastCreatedAt, :lastId)
ORDER BY created_at DESC, id DESC
LIMIT 21;                 -- lấy dư 1 để biết còn trang sau
```

## 2. Cứu offset bằng cách nào?

**Deferred join**: subquery chỉ quét covering index, rồi mới lấy dòng đầy đủ cho 20 id.

```sql
SELECT p.* FROM posts p
JOIN (SELECT id FROM posts ORDER BY created_at DESC LIMIT 20 OFFSET 100000) t USING (id);
```

Không giúp khi thiếu index cho sort/filter, hoặc khi offset vốn nhỏ.

## 3. Hợp đồng API cần ghi rõ gì?

- **Page bắt đầu từ 0 hay 1** (Spring Data `Pageable` mặc định 0): lệch một là bug kinh điển giữa frontend và backend.
- **Giới hạn `size`**, ví dụ tối đa 100.
- **Whitelist field sort**: map `sort=price` sang cột cụ thể. Nhận tên cột tuỳ ý gây SQL injection (`ORDER BY` nối chuỗi) hoặc sort theo cột không index làm sập DB.
- **`COUNT(*)` trên bảng lớn rất đắt**: cân nhắc bỏ `totalElements`, dùng `Slice` thay `Page`.

## Tóm tắt

- Offset: đơn giản, nhảy trang, chậm dần, trùng/sót khi dữ liệu đổi.
- Cursor: nhanh đều, ổn định, không nhảy trang.
- Cursor cần sort duy nhất, index khớp, cursor opaque.
- Whitelist cột sort, giới hạn size.

## Câu hỏi nối tiếp

- **Cursor quay lại trang trước được không?** Được: lưu cả cursor đầu, đảo chiều so sánh và sort.
- **Chứng minh khác biệt?** `EXPLAIN ANALYZE`: offset 100k đọc 100k dòng, keyset đọc đúng 21.
- **Spring Data hỗ trợ keyset?** Có, `ScrollPosition`/`Window` (từ Spring Data 3.1).
- **Bẫy:** "Offset chỉ có vấn đề hiệu năng." Vấn đề đúng đắn (trùng/sót khi dữ liệu đổi) thường nặng hơn với feed thời gian thực.
