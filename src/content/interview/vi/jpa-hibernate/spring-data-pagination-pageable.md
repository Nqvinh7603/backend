---
title: "Phân trang trong Spring Data hoạt động thế nào? Page khác Slice ra sao?"
level: junior
access: free
order: 410
subtopic: spring-data-queries
tags: [pagination, spring-data, pageable]
posts: [phan-trang-va-loc-dong-jpa-specification]
related: [jpa-specification-dynamic-filtering, slow-search-pagination-large-table]
---

## Trả lời ngắn

Phân trang dựa trên **`LIMIT`** (lấy bao nhiêu dòng) và **`OFFSET`** (bỏ qua bao nhiêu dòng): trang 3, mỗi trang 10 dòng là `OFFSET 20`. Spring Data nhận **`Pageable`** (page **đếm từ 0**, size, sort) và sinh SQL tương ứng. **`Page`** chạy thêm `COUNT` để biết tổng số trang; **`Slice`** chỉ lấy `size + 1` dòng để biết còn trang sau không.

## 1. Controller nhận Pageable thế nào?

```java
@GetMapping("/products")
Page<ProductDto> list(@PageableDefault(size = 20, sort = "createdAt",
                      direction = Sort.Direction.DESC) Pageable pageable) {
    return productService.search(pageable);   // GET /products?page=0&size=20&sort=price,asc
}
```

Viết `@RequestParam int page` mà URL thiếu `page` thì **lỗi 400**, vì `int` không nhận null. Sửa: `defaultValue = "0"`, hoặc dùng thẳng `Pageable`.

## 2. Page khác Slice ra sao?

| Tiêu chí | `Page` | `Slice` |
|---|---|---|
| Truy vấn | Dữ liệu + `COUNT(*)` | Dữ liệu với `size + 1` dòng |
| Biết tổng số | Có | Không, chỉ `hasNext()` |
| Hợp với | Bảng admin có số trang | Feed, cuộn vô hạn, bảng lớn |

## 3. Cần chặn gì từ tham số URL?

- **Size quá lớn**: `spring.data.web.pageable.max-page-size=100`, để không ai gọi `size=1000000`.
- **Sort tuỳ ý**: lọc theo **whitelist**. Sort theo cột không có index gây full scan; tên field nội bộ bị lộ; tên sai ném `PropertyReferenceException` thành 500. Ánh xạ tên công khai (`price`, `newest`) sang property thật.

## 4. Vì sao dòng nhảy giữa các trang?

Các dòng **cùng giá trị sort** không có thứ tự cố định. Luôn thêm một khoá duy nhất ở cuối:

```java
Sort.by("createdAt").descending().and(Sort.by("id"))   // thứ tự ổn định
```

## Tóm tắt

- `OFFSET = (trang - 1) × size`; Spring Data đếm trang từ 0.
- `Page` có `COUNT`; `Slice` chỉ biết còn trang sau.
- Giới hạn `max-page-size`, whitelist cột sort.
- Sort luôn kết thúc bằng khoá duy nhất.

## Câu hỏi nối tiếp

- **Vì sao `COUNT(*)` chậm trên bảng lớn?** Mỗi lần gọi phải quét gần hết index hoặc bảng.
- **Trả `Page` ra JSON có vấn đề gì?** `PageImpl` là kiểu nội bộ, JSON có thể đổi giữa các phiên bản. Trả `new PagedModel<>(page)`, hoặc bật `@EnableSpringDataWebSupport(pageSerializationMode = VIA_DTO)` để giữ nguyên chữ ký `Page`.
- **`@Query` có `JOIN` kèm `Pageable` cần gì?** Khai báo `countQuery` riêng (không join, không fetch), nếu không câu đếm Spring tự sinh có thể sai hoặc lỗi.
- **Trang sâu chậm dần?** Offset lớn phải đọc rồi bỏ nhiều dòng; dùng keyset (seek) pagination.
- **Bẫy:** "Page trong Spring Data đếm từ 1." Mặc định đếm từ 0, trừ khi đặt `spring.data.web.pageable.one-indexed-parameters=true`.
