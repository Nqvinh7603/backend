---
title: "PromQL: `rate` khác `irate` thế nào? Tính p99 latency từ histogram ra sao?"
level: mid
access: pro
order: 840
subtopic: sre
tags: [prometheus, promql, observability, latency]
posts: [spring-boot-actuator-va-giam-sat-production]
related: [prometheus-pull-model-cardinality, prometheus-grafana-slo-alerting, alertmanager-routing-grouping-inhibition]
quiz:
  question: "Muốn biểu đồ số request mỗi giây của cả service từ counter `http_server_requests_seconds_count`. Query đúng?"
  options:
    - "`http_server_requests_seconds_count`"
    - "`sum(rate(http_server_requests_seconds_count[5m]))`"
    - "`avg(http_server_requests_seconds_count[5m])`"
    - "`max(http_server_requests_seconds_count)`"
  answer: 1
  why: "Counter chỉ tăng, giá trị thô không có nghĩa. `rate()` tính tốc độ tăng mỗi giây trong cửa sổ, tự xử lý khi counter về 0 lúc app restart; `sum` cộng các pod lại."
  wrong:
    - "Giá trị thô là tổng số request từ lúc app start, chỉ tăng dần, không phải số request mỗi giây."
    - "`avg` không nhận range vector nên query báo lỗi. Trung bình của counter cũng không phải là tốc độ."
    - "`max` trả về counter lớn nhất trong các pod, vẫn là số tích luỹ chứ không phải tốc độ."
---

## Trả lời ngắn

**Counter** chỉ tăng, cần **`rate()`**. **`rate`** lấy trung bình cả cửa sổ, hợp cho **cảnh báo**. **`irate`** chỉ dùng 2 điểm cuối, nhạy hơn. p99 tính bằng **`histogram_quantile`** trên bucket.

| Hàm | Dùng khi |
|---|---|
| `rate(x[5m])` | req/s, lỗi/s, cảnh báo |
| `irate(x[5m])` | biểu đồ thấy gai ngắn |
| `increase(x[1h])` | tổng số trong 1 giờ |
| `histogram_quantile(0.99, ...)` | p99 latency |

**3 ý phải nói:**

1. Counter luôn đi với `rate`.
2. Cảnh báo dùng `rate`, không dùng `irate`.
3. p99 tính từ bucket, phải `sum by (le)`.

## 1. Query hay dùng

`rate` như tốc độ trung bình cả quãng đường, `irate` như kim đồng hồ tốc độ lúc này.

```promql
# tỉ lệ lỗi 5xx
sum(rate(http_server_requests_seconds_count{status=~"5.."}[5m]))
/ sum(rate(http_server_requests_seconds_count[5m]))

# p99 latency
histogram_quantile(0.99,
  sum by (le) (rate(http_server_requests_seconds_bucket[5m])))
```

Spring Boot phải bật histogram: `management.metrics.distribution.percentiles-histogram.http.server.requests=true`.

## 2. Lỗi hay gặp

- `rate(sum(...))`: sai thứ tự, mất phần xử lý restart; luôn viết `sum(rate(...))`.
- Cửa sổ quá ngắn: `rate` cần 2 mẫu trong cửa sổ; đặt ít nhất 4 lần `scrape_interval` để hụt một lần scrape không làm đứt biểu đồ.
- Chưa có series 5xx: tỉ lệ lỗi rỗng chứ không phải 0; thêm `or vector(0)` trên dashboard.
- Lấy trung bình p99 của các pod: percentile không cộng hay chia được; tính từ bucket đã gộp.

## Câu hỏi nối tiếp

- **Chọn bucket thế nào?** Có mốc gần SLO (ví dụ 300 ms), không thì p99 nội suy sai.
- **Summary hay histogram?** Summary tính percentile ở từng pod, không gộp được; histogram gộp được.
- **p99 đứng im ở 10 giây lúc sự cố?** Bucket lớn nhất là `le="10"`, request chậm hơn rơi vào `+Inf`: thêm bucket vượt timeout.
- **Bẫy:** cảnh báo bằng `irate`: một gai 10 giây cũng gọi người dậy lúc 3 giờ sáng.
