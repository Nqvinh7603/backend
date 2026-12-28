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

Cache là bản sao tạm của dữ liệu hay đọc, đặt ở chỗ đọc nhanh hơn nguồn gốc. DB đỡ tải, bù lại bản sao có thể cũ nên phải xoá (invalidation).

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

## 1. Một câu JOIN chạy 1.000 lần cho cùng một kết quả

Trang sản phẩm 123 cần một câu JOIN nặng, mất 50 ms. Có 1.000 người mở trang thì DB làm lại y nguyên 1.000 lần. Cất kết quả vào Redis sau lần đầu (cache miss), người sau lấy ra trong 0,2–0,5 ms (cache hit). Để trong bộ nhớ app bằng Caffeine thì cỡ 100 ns.

Query có index vốn chỉ mất 1–5 ms, thêm Redis lợi ít hơn nhiều.

## 2. Giá đã sửa mà trang vẫn hiện giá cũ

Admin đổi giá trong DB, bản sao trong Redis chưa biết gì. Lúc ghi phải xoá key (invalidation), kèm TTL phòng khi quên. Cache đầy thì tự đẩy bớt key ra (eviction). Mất key không mất dữ liệu, lần đọc sau lại nạp từ DB.

## 3. Từ trình duyệt tới DB, tầng nào giữ gì

| Tầng | Ví dụ | Cache cái gì |
|---|---|---|
| Trình duyệt | `Cache-Control`, `ETag` | file tĩnh, response GET |
| CDN | Cloudflare | ảnh, JS/CSS, trang công khai |
| Trong app | Caffeine | cấu hình, danh mục nhỏ rất nóng |
| Cache phân tán | Redis | object, session, counter |
| Trong DB | buffer pool | trang dữ liệu (DB tự lo) |

Càng gần người dùng càng nhanh nhưng càng khó xoá: server không với tới file trong trình duyệt của khách.

## Câu hỏi nối tiếp

- **Đo hiệu quả thế nào?** Hit rate theo loại key, p99 trước và sau, tải DB giảm bao nhiêu.
- **Cache chết thì sao?** DB phải trụ được ít nhất một lúc, hoặc có giới hạn tải.
- **Bẫy:** Thấy chậm là thêm cache ngay thì query thiếu index hay lỗi N+1 vẫn còn đó, lộ ra đúng lúc cache trống.
