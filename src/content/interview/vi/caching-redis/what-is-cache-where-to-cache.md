---
title: "Cache là gì và nên đặt cache ở những tầng nào?"
level: junior
access: free
order: 110
subtopic: cache-basics
tags: [cache, cache-layers, latency]
posts: [cache-aside-va-invalidation, cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [cache-aside-pattern, multi-level-cache-local-redis, http-caching-cache-control-etag, when-not-to-use-cache]
quiz:
  question: "Trang sản phẩm đọc giá qua Redis để nhanh hơn và đỡ tải DB. Cái giá luôn phải trả khi thêm tầng cache này là gì?"
  options:
    - "Dữ liệu có thể cũ và phải lo invalidation"
    - "DB phải chuyển sang chế độ chỉ đọc"
    - "Mất dữ liệu gốc khi cache bị xoá"
    - "Mọi lệnh ghi phải đi qua cache trước"
  answer: 0
  why: "Cache là bản sao tạm, DB vẫn là nguồn gốc nên mất cache không mất dữ liệu; cái giá là bản sao có thể cũ và phải invalidation. Ghi qua cache trước chỉ là một chiến lược (write-through), không bắt buộc."
  wrong:
    - "DB vẫn nhận lệnh ghi như trước. Cache chỉ đỡ bớt lượt đọc."
    - "Dữ liệu gốc nằm ở DB. Xoá cache thì lần đọc sau nạp lại từ DB."
    - "Đó là write-through, một cách làm trong nhiều cách. Cache-aside ghi vào DB rồi xoá key."
---

## Trả lời ngắn

**Cache** là **bản sao tạm** của dữ liệu hay đọc, đặt ở chỗ **nhanh hơn** nguồn gốc. Được **nhanh, đỡ tải DB**; cái giá là dữ liệu có thể **cũ**, phải **invalidation**.

```mermaid
flowchart TD
  B["Trình duyệt"] -->|"miss"| C["CDN"]
  C -->|"miss"| G["Gateway, Nginx"]
  G --> A["App: Caffeine"]
  A -->|"miss"| R["Redis"]
  R -->|"miss"| D["DB, buffer pool"]
```

**3 ý phải nói:**

1. Cache là bản sao, DB vẫn là gốc.
2. Cái giá: dữ liệu cũ, phải invalidation.
3. Cache có ở nhiều tầng.

## 1. Hình dung thế nào cho dễ?

Quầy thu ngân hiệu sách có kệ nhỏ 10 cuốn bán chạy:

- **Cache hit**: khách hỏi cuốn bán chạy, lấy ngay dưới quầy.
- **Cache miss**: cuốn hiếm, phải vào kho (DB), lấy ra rồi để lên kệ cho lần sau.
- Kệ có hạn nên cuốn ít người hỏi bị cất đi (**eviction**); sách tái bản thì phải thay bản trên kệ (**invalidation**).

## 2. Nhanh hơn bao nhiêu?

| Đọc từ | Thời gian điển hình |
|---|---|
| Bộ nhớ trong app (Caffeine) | ~100 ns |
| Redis cùng datacenter | ~0,2–0,5 ms |
| Query có index | ~1–5 ms |
| Query JOIN nặng | 50 ms trở lên |

## 3. Đặt cache ở tầng nào?

| Tầng | Ví dụ | Cache cái gì |
|---|---|---|
| Trình duyệt | `Cache-Control`, `ETag` | file tĩnh, response GET |
| CDN | Cloudflare | ảnh, JS/CSS, trang công khai |
| Trong app | Caffeine | cấu hình, danh mục nhỏ rất nóng |
| Cache phân tán | Redis | object, session, counter |
| Trong DB | buffer pool | trang dữ liệu (DB tự lo) |

## Câu hỏi nối tiếp

- **Đo hiệu quả thế nào?** Hit rate theo loại key, p99 trước/sau, tải DB giảm bao nhiêu.
- **Cache chết thì sao?** DB phải trụ được ít nhất một lúc, hoặc có giới hạn tải.
- **Bẫy:** "Chậm thì thêm cache." Xem query, index, N+1 trước; cache che vấn đề chứ không sửa nó.
