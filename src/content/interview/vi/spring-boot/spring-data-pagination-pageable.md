---
title: "Phân trang trong Spring Data hoạt động thế nào? Page khác Slice ra sao?"
level: junior
access: free
order: 260
tags: [pagination, spring-data, pageable]
posts: [phan-trang-va-loc-dong-jpa-specification]
related: [jpa-specification-dynamic-filtering, slow-search-pagination-large-table]
---

## Trả lời ngắn

Phân trang dựa trên `LIMIT` (lấy bao nhiêu dòng) và `OFFSET` (bỏ qua bao nhiêu dòng): trang thứ `n` (đếm từ 1), mỗi trang `size` dòng thì `OFFSET = (n - 1) × size`, ví dụ trang 3 mỗi trang 10 dòng là `OFFSET 20`. Spring Data nhận `Pageable` (page đếm từ 0, size, sort) và sinh câu SQL tương ứng. `Page` chạy thêm một câu `COUNT` để biết tổng số trang; `Slice` chỉ lấy `size + 1` dòng để biết còn trang sau hay không, rẻ hơn và hợp cho cuộn vô hạn.

## Giải thích sâu

```java
@GetMapping("/products")
Page<ProductDto> list(@PageableDefault(size = 20, sort = "createdAt",
                      direction = Sort.Direction.DESC) Pageable pageable) {
    return productService.search(pageable);
}
```

Nếu viết `@RequestParam int page` mà URL không có `page`, Spring ném lỗi 400 (`MissingServletRequestParameterException`) vì `int` không nhận null. Sửa: `@RequestParam(defaultValue = "0") int page`, hoặc dùng thẳng `Pageable`. Cũng nên giới hạn kích thước: `spring.data.web.pageable.max-page-size=100` để không ai gọi `size=1000000`.

Tham số `sort` từ URL phải được lọc theo whitelist: người dùng có thể sort theo cột không có index (gây full scan, sort trên đĩa), theo field nội bộ không nên lộ, hoặc gửi tên property sai làm ném `PropertyReferenceException` thành lỗi 500. Ánh xạ tên công khai (`price`, `newest`) sang property thật.

| | `Page` | `Slice` |
|---|---|---|
| Truy vấn | Dữ liệu + `COUNT(*)` | Dữ liệu với `size + 1` |
| Biết tổng số | Có | Không, chỉ `hasNext()` |
| Hợp với | Bảng admin có số trang | Feed, cuộn vô hạn, bảng lớn |

Luôn sort theo một khoá duy nhất cuối cùng (ví dụ thêm `id`), nếu không các dòng cùng giá trị sort có thể nhảy giữa các trang.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: vì sao `COUNT(*)` chậm trên bảng lớn? Nó phải quét gần hết index/bảng mỗi lần gọi.
- Spring Data 3.3+ khuyến nghị serialize `PagedModel` thay vì trả thẳng `PageImpl` để JSON ổn định.
- Ý ghi điểm: offset lớn chậm dần; trang sâu nên dùng keyset (seek) pagination.
- **Hiểu lầm thường gặp:** "page trong Spring Data đếm từ 1". Mặc định đếm từ 0, trừ khi đặt `one-indexed-parameters=true`.
