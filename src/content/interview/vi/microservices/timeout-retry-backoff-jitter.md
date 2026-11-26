---
title: "Vì sao mọi lời gọi ra ngoài cần timeout, và retry với backoff, jitter thế nào cho đúng?"
level: junior
access: free
order: 70
tags: [resilience, timeout, retry]
posts: [timeout-retry-va-circuit-breaker]
related: [circuit-breaker-bulkhead-cascading-failure, idempotency-key-external-call-timeout, idempotency-distributed-systems]
---

## Trả lời ngắn

Không có timeout, một dependency treo sẽ giữ thread mãi; pool thread có hạn (Tomcat mặc định 200) nên vài phút sau cả API không liên quan cũng chết. Chỉ retry lỗi thoáng qua (timeout, lỗi kết nối, 429, 502, 503, 504), không retry lỗi do request (400, 401, 403, 404, 422). Retry dùng exponential backoff có giới hạn trên và jitter để các client không cùng dội lại một lúc.

## Giải thích sâu

### Timeout

- Connect timeout ngắn (1–2 giây): không kết nối được thì thường không bao giờ được.
- Read timeout theo p99 của bên kia cộng biên, không phải 30–60 giây mặc định.
- Deadline tổng cho cả các lần retry, để người dùng không chờ 3 × timeout.

### Retry

Lỗi do request gửi lại y nguyên vẫn sai. Tôn trọng `Retry-After` khi có. Thao tác ghi chỉ retry khi chắc idempotent (thường nhờ idempotency key).

### Backoff và jitter

```java
long cap = 10_000, base = 100;
long exp = Math.min(cap, base * (1L << attempt));
long sleep = ThreadLocalRandom.current().nextLong(exp + 1); // full jitter
```

Backoff (100 ms, 200, 400…) cho bên kia thời gian hồi phục. Không có jitter, hàng nghìn client lỗi cùng lúc sẽ retry cùng lúc, tạo các đợt tải đồng bộ (thundering herd) đập vào dịch vụ đang yếu. Full jitter (ngẫu nhiên từ 0 tới mức tối đa) trải tải đều nhất.

Retry ở nhiều tầng nhân tải: 3 tầng × 3 lần = 27 lời gọi cho một request. Chỉ retry ở một tầng, gần lỗi nhất, và giới hạn bằng retry budget (ví dụ tối đa 10% lưu lượng là retry).

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Timeout bao nhiêu là hợp lý?" → đo p99/p99.9 của dependency, đặt timeout trên đó, xem lại khi SLA đổi.
- Trong Spring: `RestClient`/`WebClient` cấu hình timeout ở HTTP client (JDK HttpClient, Reactor Netty), retry bằng Resilience4j `Retry`.
- Ý Senior: connect timeout an toàn để retry hơn read timeout, vì với read timeout bên kia có thể đã xử lý xong.
- **Hiểu lầm thường gặp:** retry nhiều lần làm hệ thống bền hơn. Khi dependency quá tải, retry không giới hạn chính là thứ làm nó sập hẳn.
