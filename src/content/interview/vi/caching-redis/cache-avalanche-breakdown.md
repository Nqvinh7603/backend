---
title: "Cache avalanche, cache breakdown (hot key hết hạn) là gì và xử lý thế nào?"
level: mid
access: pro
order: 70
tags: [cache-avalanche, cache-stampede, resilience]
posts: [su-co-cache-avalanche-breakdown-penetration]
related: [cache-penetration-bloom-filter, redis-ttl-expiration-eviction, multi-level-cache-local-redis]
---

## Trả lời ngắn

Avalanche: rất nhiều key hết hạn cùng lúc hoặc cả cụm cache chết, toàn bộ tải dồn xuống DB. Breakdown (stampede): một key cực nóng hết hạn, hàng nghìn request cùng miss và cùng đi nạp lại từ DB. Penetration là trường hợp thứ ba: truy vấn key không tồn tại nên cache không bao giờ hit. Cách chữa: TTL có jitter, single-flight/lock khi nạp lại, làm mới sớm, và circuit breaker khi cache sập.

## Giải thích sâu

### Breakdown: chọn cách nào

| Cách | Ý tưởng | Đánh đổi |
|---|---|---|
| Mutex / single-flight | Chỉ một request nạp DB, số còn lại chờ hoặc trả bản cũ | Thêm latency cho người chờ |
| Logical expiry | Lưu kèm thời điểm hết hạn logic; khi quá hạn trả bản cũ và nạp nền | Chấp nhận dữ liệu hơi cũ |
| Refresh-ahead / XFetch | Làm mới ngẫu nhiên trước khi hết hạn | Tốn thêm vài lần đọc DB |
| Không đặt TTL cho key nóng | Chủ động invalidate khi đổi | Phải chắc chắn invalidation đúng |

Trong một JVM, Caffeine `LoadingCache` đã gộp các lần nạp cùng key (single-flight). Giữa nhiều instance, dùng `SET lock:key token NX PX 3000` để chỉ một instance nạp.

### Avalanche

- TTL = base + random (ví dụ 600s ± 10%) để key không hết hạn đồng loạt sau khi warm-up hoặc deploy.
- Cache nhiều tầng: local cache vẫn đỡ khi Redis chậm.
- Khi cả cụm Redis chết lúc cao điểm: circuit breaker với timeout ngắn (vài chục ms) để không treo thread, giới hạn đồng thời request xuống DB (bulkhead), trả dữ liệu mặc định/bản cũ cho endpoint không quan trọng, ưu tiên luồng thanh toán. Không để mọi request "fallback DB" vì DB sẽ sập theo.

## Mẹo trả lời / Câu hỏi nối tiếp

- Phân biệt rõ ba khái niệm trước khi trình bày giải pháp; người phỏng vấn hay kiểm tra điều này.
- Hỏi tiếp: warm-up cache sau deploy thế nào? Nạp trước top key nóng, tăng tải dần.
- Ý Senior: load shedding có chủ đích tốt hơn để DB sập; mục tiêu là suy giảm có kiểm soát.
- **Hiểu lầm thường gặp:** thêm replica Redis là chống được avalanche. Avalanche do TTL đồng loạt thì replica không giúp gì.
