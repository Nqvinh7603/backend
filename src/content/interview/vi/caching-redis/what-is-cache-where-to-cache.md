---
title: "Cache là gì, đặt cache ở những tầng nào, và khi nào không nên cache?"
level: junior
access: free
order: 110
subtopic: cache-basics
tags: [cache, cache-layers, latency]
posts: [cache-aside-va-invalidation, cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [cache-aside-pattern, multi-level-cache-local-redis, http-caching-cache-control-etag, when-not-to-use-cache]
---

## Trả lời ngắn

**Cache** là nơi giữ **bản sao tạm** của dữ liệu hay đọc hoặc tốn công tính, đặt **gần người dùng hơn hoặc nhanh hơn** nguồn gốc. Lợi ích: **giảm độ trễ**, **giảm tải DB**, đỡ tính lại việc nặng. Cái giá: dữ liệu có thể **cũ**, thêm một thứ phải vận hành, và bài toán **invalidation** (xoá cache đúng lúc). Đừng cache khi dữ liệu đổi liên tục, ít được đọc lại, hoặc phải luôn chính xác tuyệt đối.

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

## 4. Khi nào không nên cache?

- Dữ liệu **đổi nhanh hơn được đọc** (vị trí GPS mỗi giây): hit rate thấp, tốn công invalidation.
- Đọc **gần như ngẫu nhiên**, không có key nóng.
- Phải **chính xác tuyệt đối** tại thời điểm đọc: số dư khi trừ tiền, tồn kho lúc chốt đơn.
- Query vốn **đã nhanh** (lấy theo khoá chính, vài ms) và DB còn dư sức.
- Dữ liệu nhạy cảm mà cache không được bảo vệ như DB.

## Tóm tắt

- Cache = bản sao tạm, nhanh hơn hoặc gần hơn nguồn.
- Được: độ trễ, tải DB, tính toán; mất: dữ liệu cũ, invalidation.
- Nhiều tầng: browser, CDN, proxy, in-process, Redis, DB.
- Không cache dữ liệu đổi liên tục, ít đọc lại, hay cần chính xác tuyệt đối.

## Câu hỏi nối tiếp

- **Đo cache có hiệu quả không thế nào?** Hit rate theo từng loại key, p99 latency trước/sau, tải DB giảm bao nhiêu.
- **Cache chết thì sao?** Thiết kế để DB chịu được (ít nhất trong thời gian ngắn) hoặc có giới hạn tải; nếu không, cache đã thành phụ thuộc bắt buộc.
- **Bẫy:** "Chậm thì thêm cache." Trước hết xem query, index, N+1; cache che vấn đề chứ không sửa nó.

::::deep[Ba câu hỏi trước khi thêm một cache]
1. **Dữ liệu cũ bao lâu thì chấp nhận được?** Câu trả lời quyết định TTL và có cần xoá chủ động khi ghi.
2. **Key là gì và có bao nhiêu key nóng?** Nếu không trả lời được thì hit rate sẽ khó đoán; đo phân bố truy cập trước.
3. **Khi cache trống hoàn toàn** (khởi động lại, flush) thì DB có trụ được không? Nếu không, cần warm-up, request coalescing hoặc giới hạn tải để tránh cache stampede.
::::
