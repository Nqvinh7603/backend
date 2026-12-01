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
---

## Trả lời ngắn

**Cache** là **bản sao tạm** của dữ liệu hay đọc hoặc tốn công tính, đặt **gần người dùng hơn hoặc nhanh hơn** nguồn gốc. Được: **giảm độ trễ, giảm tải DB**; mất: dữ liệu có thể **cũ** và phải lo **invalidation**.

```mermaid
flowchart TD
  B["Trình duyệt"] -->|"miss"| C["CDN"]
  C -->|"miss"| G["Gateway, Nginx"]
  G --> A["App: Caffeine"]
  A -->|"miss"| R["Redis"]
  R -->|"miss"| D["DB, buffer pool"]
```

**3 ý phải nói:**

1. Cache = **bản sao tạm**, nhanh hơn hoặc gần hơn nguồn: Caffeine ~100 ns, Redis ~0,2–0,5 ms, query có index ~1–5 ms.
2. Được **độ trễ, tải DB, tính toán**; mất: **dữ liệu cũ**, thêm thứ phải vận hành, bài toán **invalidation**.
3. Cache ở **nhiều tầng**: browser, CDN, proxy, trong app, Redis, DB; mỗi tầng cache một loại dữ liệu khác nhau.

## 1. Hình dung thế nào cho dễ?

Quầy thu ngân hiệu sách có một kệ nhỏ chứa 10 cuốn bán chạy:

- **Cache hit**: khách hỏi cuốn bán chạy, lấy ngay dưới quầy.
- **Cache miss**: cuốn hiếm, phải vào kho (DB); lấy ra rồi tiện để lên kệ cho lần sau.
- Kệ có hạn nên cuốn ít người hỏi bị cất đi (**eviction**); sách tái bản thì phải thay bản trên kệ (**invalidation**).

## 2. Chênh lệch tốc độ là bao nhiêu?

| Đọc từ | Thời gian điển hình |
|---|---|
| Bộ nhớ trong process (Caffeine) | ~100 ns |
| Redis cùng datacenter | ~0,2–0,5 ms (một vòng mạng) |
| Query PostgreSQL có index | ~1–5 ms |
| Query nặng, JOIN nhiều bảng | 50 ms trở lên |
| Gọi sang region khác | 100 ms trở lên |

## 3. Đặt cache ở những tầng nào?

| Tầng | Ví dụ | Cache cái gì |
|---|---|---|
| Trình duyệt | `Cache-Control`, `ETag` | File tĩnh, response GET |
| CDN | Cloudflare, CloudFront | Ảnh, JS/CSS, trang công khai |
| Gateway / reverse proxy | Nginx `proxy_cache` | Response đọc nhiều, ít đổi |
| Trong ứng dụng | Caffeine | Cấu hình, danh mục nhỏ, rất nóng |
| Cache phân tán | Redis, Memcached | Object, session, bộ đếm, kết quả query |
| Trong DB | Buffer pool, page cache | Trang dữ liệu (DB tự lo) |

## Câu hỏi nối tiếp

- **Đo cache có hiệu quả không thế nào?** Hit rate theo từng loại key, p99 latency trước/sau, tải DB giảm bao nhiêu.
- **Cache chết thì sao?** Thiết kế để DB chịu được (ít nhất trong thời gian ngắn) hoặc có giới hạn tải; nếu không, cache đã thành phụ thuộc bắt buộc.
- **Bẫy:** "Chậm thì thêm cache." Trước hết xem query, index, N+1; cache che vấn đề chứ không sửa nó.

::::deep[Ba câu hỏi trước khi thêm một cache]
1. **Dữ liệu cũ bao lâu thì chấp nhận được?** Câu trả lời quyết định TTL và có cần xoá chủ động khi ghi.
2. **Key là gì và có bao nhiêu key nóng?** Nếu không trả lời được thì hit rate sẽ khó đoán; đo phân bố truy cập trước.
3. **Khi cache trống hoàn toàn** (khởi động lại, flush) thì DB có trụ được không? Nếu không, cần warm-up, request coalescing hoặc giới hạn tải để tránh cache stampede.
::::
