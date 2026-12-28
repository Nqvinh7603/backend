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

Spring Data nhận `Pageable` rồi sinh `LIMIT`/`OFFSET`. Trả `Page` thì chạy thêm `COUNT` để biết tổng; trả `Slice` thì chỉ biết còn trang sau không.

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

## 1. `Pageable` đổi `page` và `size` thành `OFFSET`

Client gọi `/products?page=2&size=10`. Spring đếm từ 0 nên đây là trang thứ ba, và DB phải bỏ qua 2 × 10 = 20 dòng đầu. Controller chỉ cần khai một tham số `Pageable`; client không gửi gì thì lấy 20 dòng, xếp theo `createdAt`:

```java
@GetMapping("/products")
Page<ProductDto> list(@PageableDefault(size = 20, sort = "createdAt") Pageable pageable) {
    return productService.search(pageable);   // ?page=0&size=20&sort=price,asc
}
```

## 2. Khi nào trả `Page`, khi nào trả `Slice`

Bảng admin hiện "trang 3 trên 52" thì phải trả `Page`, vì muốn biết tổng thì phải `COUNT(*)`. Trên bảng lớn, câu đếm này có khi chậm hơn cả câu lấy dữ liệu.

Feed cuộn vô hạn chỉ cần biết còn nữa hay hết, nên trả `Slice`. Xin 20 dòng thì Spring lấy 21, thấy dòng thứ 21 là `hasNext()` trả về true. Màn hình không hiện tổng số thì cứ chọn `Slice`.

## 3. Thêm `id` vào sort để tránh trùng dòng

Import 500 sản phẩm một lượt thì chúng có thể cùng `createdAt`. Với những dòng bằng nhau như vậy DB không hứa thứ tự nào, nên câu lấy trang đầu và câu lấy trang sau có thể xếp khác nhau. Kết quả là có dòng hiện hai lần, có dòng không bao giờ hiện. Thêm khoá duy nhất vào cuối là hết:

```java
Sort.by("createdAt").descending().and(Sort.by("id"))
```

## Câu hỏi nối tiếp

- **Chặn gì từ tham số URL?** Hạ `max-page-size` xuống 100 (mặc định 2.000), và chỉ cho sắp xếp theo các cột trong whitelist.
- **Trang sâu chậm dần?** `OFFSET` lớn phải đọc rồi bỏ nhiều dòng; dùng keyset pagination.
- **Bẫy:** Giao diện ghi "trang 1" rồi gửi luôn `page=1` thì người dùng không bao giờ thấy trang đầu. Trừ đi 1, hoặc bật `one-indexed-parameters`.
