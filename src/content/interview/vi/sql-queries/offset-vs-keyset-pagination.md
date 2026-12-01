---
title: "LIMIT và OFFSET dùng để làm gì? Vì sao OFFSET lớn chậm và thay bằng gì?"
level: mid
access: free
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
---

## Trả lời ngắn

`LIMIT 20 OFFSET 100000` buộc database **đọc rồi vứt** 100.000 dòng trước khi trả 20, nên trang càng sâu càng chậm. **Keyset pagination** nhớ giá trị sắp xếp của dòng cuối trang trước và lọc `WHERE (created_at, id) < (?, ?)`: mỗi trang chỉ là **một lần seek index**.

```mermaid
flowchart TD
  O["OFFSET 100000<br/>LIMIT 20"] --> R["Đọc 100.020 dòng<br/>vứt 100.000"]
  K["Keyset: lọc sau<br/>dòng cuối, LIMIT 20"] --> S["Một lần seek index<br/>đọc 20 dòng"]
```

**3 ý phải nói:**

1. **`OFFSET n` đọc rồi bỏ n dòng**: trang càng sâu càng chậm, tăng tuyến tính.
2. **Keyset** lọc theo giá trị dòng cuối trang trước, mỗi trang **một lần seek index**; luôn thêm **`id` làm tiebreaker**.
3. Cần nhảy theo số trang: **giới hạn độ sâu** hoặc dùng **deferred join**.

## 1. LIMIT và OFFSET làm gì?

`LIMIT n` lấy tối đa n dòng, `OFFSET m` bỏ qua m dòng đầu: phân trang kiểu "trang 3, mỗi trang 20" là `LIMIT 20 OFFSET 40`.

```sql
SELECT id, title FROM post ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET 40;  -- trang 3
```

- **Luôn kèm `ORDER BY` trên cột duy nhất** (thêm `id`): không có thứ tự thì database trả theo thứ tự tuỳ ý, hai trang có thể lặp hoặc sót dòng.
- MySQL và PostgreSQL viết `LIMIT ... OFFSET ...`; chuẩn SQL là `OFFSET 40 ROWS FETCH FIRST 20 ROWS ONLY`.
- Hợp với **bảng nhỏ, trang nông**, trang quản trị cần nhảy tới trang N.

## 2. Hai cách viết khác nhau thế nào?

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

## 3. So sánh?

| Tiêu chí | Offset | Keyset |
|---|---|---|
| Trang sâu | Chậm dần | Ổn định |
| Nhảy tới trang N | Có | Không, chỉ trước/sau |
| Dữ liệu chèn/xoá giữa chừng | Lặp hoặc sót dòng | Ổn định |
| Cột phân định duy nhất | Nên có | Bắt buộc |

## 4. Dùng trong sản phẩm thế nào?

- **API, cuộn vô hạn**: keyset, trả **cursor** mã hoá (base64 của `created_at,id`) thay vì số trang. Spring Data có `ScrollPosition` / `Window`.
- **Trang quản trị cần số trang**: giới hạn số trang tối đa, hoặc **deferred join**: lấy `id` bằng covering index với offset, rồi join lấy cột đầy đủ.
- **Tổng số trang**: `COUNT(*)` cũng đắt; hiện "khoảng" hoặc bỏ.

## Câu hỏi nối tiếp

- **Sắp xếp theo cột không duy nhất thì sao?** Thêm `id` vào cả `ORDER BY`, index và điều kiện.
- **Elasticsearch làm gì tương tự?** `search_after`, cùng ý tưởng.
- **Cursor trả cho client dạng gì?** **Opaque** (client không đọc được): base64 `{createdAt, id}`, có thể ký HMAC, để client không tự chế và bạn đổi cách sort mà không vỡ hợp đồng.
- **Bẫy:** "Có index thì OFFSET nhanh." Index chỉ giúp khỏi sort; vẫn phải đi qua mọi entry bị bỏ.

::::deep[Keyset bằng Spring Data và deferred join cho trang quản trị]
Spring Data (3.1+) có sẵn keyset scrolling:

```java
interface PostRepository extends JpaRepository<Post, Long> {
    Window<Post> findFirst20ByOrderByCreatedAtDescIdDesc(ScrollPosition position);
}

Window<Post> page = repo.findFirst20ByOrderByCreatedAtDescIdDesc(ScrollPosition.keyset());
Window<Post> next = repo.findFirst20ByOrderByCreatedAtDescIdDesc(page.positionAt(page.size() - 1));
// page.hasNext(): còn trang sau; vị trí trả cho client dưới dạng cursor đã mã hoá
```

Deferred join khi buộc phải có số trang: chỉ quét index hẹp để lấy `id`, rồi mới đọc dòng đầy đủ cho 20 id.

```sql
SELECT p.* FROM post p
JOIN (SELECT id FROM post ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET 100000) t USING (id)
ORDER BY p.created_at DESC, p.id DESC;
```

Vẫn đi qua 100.020 entry index, nhưng không đọc 100.000 dòng dữ liệu; nhanh hơn nhiều với bảng rộng. Tổng số dòng xấp xỉ trên PostgreSQL: `SELECT reltuples FROM pg_class WHERE relname = 'post'`.
::::

::::deep[Hợp đồng API khi phân trang]
- **Page bắt đầu từ 0 hay 1** (Spring Data `Pageable` mặc định 0): lệch một là bug kinh điển giữa frontend và backend.
- **Giới hạn `size`**, ví dụ tối đa 100.
- **Whitelist field sort**: map `sort=price` sang cột cụ thể. Nhận tên cột tuỳ ý gây SQL injection (`ORDER BY` nối chuỗi) hoặc sort theo cột không index làm sập DB.
- **`COUNT(*)` trên bảng lớn rất đắt**: cân nhắc bỏ `totalElements`, dùng `Slice` thay `Page`.
- **Lấy dư 1 dòng** (`LIMIT 21` cho trang 20) để biết còn trang sau mà không cần đếm.
- **Quay lại trang trước**: lưu cả cursor đầu, đảo chiều so sánh và sort.

Offset hợp bảng quản trị nhỏ cần nhảy trang; cursor cho feed, danh sách lớn, infinite scroll, export. Với feed thời gian thực, trùng/sót dòng khi dữ liệu đổi giữa hai lần gọi thường là vấn đề nặng hơn cả tốc độ.
::::
