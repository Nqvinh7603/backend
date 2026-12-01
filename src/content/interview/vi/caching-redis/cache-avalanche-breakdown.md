---
title: "Cache avalanche, cache breakdown (hot key hết hạn) là gì và xử lý thế nào?"
level: mid
access: pro
order: 320
subtopic: cache-failures
tags: [cache-avalanche, cache-stampede, resilience]
posts: [su-co-cache-avalanche-breakdown-penetration]
related: [cache-penetration-bloom-filter, redis-ttl-expiration-eviction, multi-level-cache-local-redis]
quiz:
  question: "Một key trang chủ cực nóng hết hạn, hàng nghìn request cùng miss và cùng query DB. Cách xử lý đúng trọng tâm nhất là gì?"
  options:
    - "Chỉ một request nạp lại (single-flight hoặc lock), số còn lại chờ hoặc trả bản cũ"
    - "Thêm jitter vào TTL để các key hết hạn lệch nhau"
    - "Cache giá trị null với TTL ngắn để chặn miss lặp lại"
    - "Đặt Bloom filter trước cache để chặn request xuống DB"
  answer: 0
  why: "Đây là breakdown (stampede) của một hot key: cần gom các lần nạp về một. Jitter chữa avalanche (nhiều key hết hạn cùng lúc), còn cache null và Bloom filter chữa penetration."
---

## Trả lời ngắn

**Avalanche**: rất nhiều key hết hạn cùng lúc, hoặc cả cụm cache sập, toàn bộ tải dồn xuống DB. **Breakdown** (stampede): **một key cực nóng** hết hạn, hàng nghìn request cùng miss và cùng đi nạp lại.

```mermaid
flowchart TD
  M["Miss dồn xuống DB"] --> Q{"Nguyên nhân?"}
  Q -->|"nhiều key cùng hết hạn"| A["TTL có jitter"]
  Q -->|"một hot key hết hạn"| B["Chỉ một request nạp"]
  Q -->|"cả cụm cache sập"| C["Circuit breaker, trả bản cũ"]
```

**3 ý phải nói:**

1. **TTL = base + random** (ví dụ 600 s ± 10%) để key không **hết hạn đồng loạt** sau deploy hay warm-up.
2. Hot key: **chỉ một request nạp lại** (single-flight hoặc lock `SET NX PX`), số còn lại chờ hoặc trả bản cũ.
3. Cache sập: **circuit breaker**, bulkhead, trả bản cũ, ưu tiên luồng quan trọng; khác **penetration** (hỏi key không tồn tại).

## 1. Ba khái niệm khác nhau thế nào?

| Hiện tượng | Nguyên nhân | Cách chữa chính |
|---|---|---|
| Avalanche | Nhiều key hết hạn cùng lúc, hoặc Redis sập | TTL + jitter, cache nhiều tầng, circuit breaker |
| Breakdown | Một hot key hết hạn | Single-flight, logical expiry, làm mới sớm |
| Penetration | Truy vấn key **không tồn tại**, cache không bao giờ hit | Cache giá trị rỗng, Bloom filter |

Nói rõ ba khái niệm trước khi nói giải pháp: người phỏng vấn hay kiểm tra chỗ này.

## 2. Chống breakdown thế nào?

| Cách | Ý tưởng | Đánh đổi |
|---|---|---|
| Mutex / single-flight | Chỉ một request nạp DB; số còn lại chờ hoặc trả bản cũ | Người chờ bị chậm thêm |
| Logical expiry | Lưu kèm hạn logic; quá hạn thì trả bản cũ và nạp ở nền | Chấp nhận dữ liệu hơi cũ |
| Refresh-ahead / XFetch | Làm mới ngẫu nhiên trước khi hết hạn | Tốn thêm vài lần đọc DB |
| Không TTL cho key nóng | Chủ động xoá khi dữ liệu đổi | Phải chắc invalidation đúng |

```text
SET lock:product:42 <token> NX PX 3000   # chỉ một instance được nạp lại
# Trong một JVM: Caffeine LoadingCache đã gộp các lần nạp cùng key
```

## 3. Chống avalanche thế nào?

- **TTL = base + random**, ví dụ 600 s ± 10%, để key không hết hạn đồng loạt sau warm-up hoặc deploy.
- **Cache nhiều tầng**: local cache trong JVM vẫn đỡ khi Redis chậm.
- **Khi cả cụm Redis chết lúc cao điểm**: xem mục 4.

## 4. Redis sập giữa giờ cao điểm thì làm gì?

1. **Circuit breaker, timeout ngắn** (vài chục ms) để thread không treo chờ Redis.
2. **Giới hạn số request xuống DB** (bulkhead); không để mọi request "fallback DB".
3. **Trả dữ liệu mặc định hoặc bản cũ** cho endpoint không quan trọng.
4. **Ưu tiên luồng quan trọng** như thanh toán.

Mục tiêu là **suy giảm có kiểm soát**: chủ động bỏ bớt tải tốt hơn để DB sập theo.

## Câu hỏi nối tiếp

- **Warm-up cache sau deploy thế nào?** Nạp trước các key nóng nhất, tăng tải dần.
- **Lock nạp lại hết hạn trước khi nạp xong thì sao?** Request khác sẽ nạp trùng; đặt `PX` dài hơn thời gian nạp và xoá lock bằng đúng token của mình.
- **Vì sao không cho mọi request fallback xuống DB?** DB không chịu được toàn bộ tải của cache, sẽ sập theo.
- **Bẫy:** "Thêm replica Redis là chống được avalanche." Avalanche do TTL đồng loạt thì replica không giúp gì.
