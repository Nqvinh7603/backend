---
title: "Phân trang trong Spring Data hoạt động thế nào? Page khác Slice ra sao?"
level: junior
access: pro
order: 410
subtopic: spring-data-queries
tags: [pagination, spring-data, pageable]
posts: [phan-trang-va-loc-dong-jpa-specification]
related: [jpa-specification-dynamic-filtering, slow-search-pagination-large-table]
quiz:
  question: "API danh sách sort theo `createdAt`, nhiều dòng trùng `createdAt`. Người dùng thấy một dòng xuất hiện ở cả trang 1 và trang 2. Sửa thế nào?"
  options:
    - "Đổi kiểu trả về từ `Page` sang `Slice`"
    - "Tăng `max-page-size` để có ít trang hơn"
    - "Đánh số trang từ 1 thay vì từ 0"
    - "Thêm `id` vào cuối sort để thứ tự là duy nhất"
  answer: 3
  why: "Các dòng cùng `createdAt` không có thứ tự cố định, nên mỗi câu `OFFSET` có thể xếp khác nhau. Sort kết thúc bằng khoá duy nhất thì thứ tự ổn định giữa các trang."
  wrong:
    - "`Slice` chỉ bỏ câu `COUNT`; nó vẫn dùng `LIMIT`/`OFFSET` trên cùng thứ tự không ổn định đó."
    - "`max-page-size` chỉ là trần cho cỡ trang client xin; ranh giới trang vẫn có thể rơi vào giữa các dòng trùng `createdAt`."
    - "Đánh số trang chỉ đổi cách tính `OFFSET`; thứ tự giữa các dòng trùng `createdAt` vẫn không cố định."
---

## Trả lời ngắn

Spring Data nhận **`Pageable`** (trang **đếm từ 0**, cỡ trang, sắp xếp) rồi sinh `LIMIT`/`OFFSET`. **`Page`** thêm `COUNT` để biết tổng; **`Slice`** chỉ biết còn trang sau không.

```mermaid
flowchart TD
  C["page 2, size 10"] --> S["LIMIT 10 OFFSET 20"]
  S --> Q{"Kiểu trả về?"}
  Q -->|"Page"| A["thêm COUNT<br/>biết tổng số trang"]
  Q -->|"Slice"| B["lấy size + 1 dòng<br/>chỉ biết hasNext"]
```

**3 ý phải nói:**

1. Trang trong Spring Data đếm từ 0.
2. Giới hạn cỡ trang, whitelist cột sort.
3. Sắp xếp luôn kết thúc bằng khoá duy nhất như `id`.

## 1. Controller nhận Pageable thế nào?

Giống chia sách thành từng trang: `size` là số dòng mỗi trang, `page` là đang ở trang nào.

```java
@GetMapping("/products")
Page<ProductDto> list(@PageableDefault(size = 20, sort = "createdAt") Pageable pageable) {
    return productService.search(pageable);   // ?page=0&size=20&sort=price,asc
}
```

## 2. `Page` khác `Slice` ra sao?

| | `Page` | `Slice` |
|---|---|---|
| Truy vấn | dữ liệu + `COUNT(*)` | dữ liệu, lấy dư 1 dòng |
| Biết tổng số | có | không, chỉ `hasNext()` |
| Hợp với | bảng admin có số trang | feed, cuộn vô hạn |

## 3. Vì sao một dòng hiện ở cả hai trang?

Các dòng **cùng giá trị sắp xếp** (cùng `createdAt`) không có thứ tự cố định, mỗi lần truy vấn có thể xếp khác. Thêm khoá duy nhất ở cuối:

```java
Sort.by("createdAt").descending().and(Sort.by("id"))
```

## Câu hỏi nối tiếp

- **Chặn gì từ tham số URL?** `max-page-size=100`, và chỉ cho sắp xếp theo các cột trong whitelist.
- **Trang sâu chậm dần?** `OFFSET` lớn phải đọc rồi bỏ nhiều dòng; dùng keyset pagination.
- **Bẫy:** "Trang trong Spring Data đếm từ 1." Mặc định đếm từ 0, trừ khi bật `one-indexed-parameters`.
