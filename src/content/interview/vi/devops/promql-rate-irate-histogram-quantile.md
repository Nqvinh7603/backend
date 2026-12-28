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

Counter chỉ tăng nên phải bọc trong `rate()`. `rate` lấy trung bình cả cửa sổ, hợp cho cảnh báo; `irate` chỉ dùng 2 điểm cuối, nhạy hơn. p99 tính bằng `histogram_quantile` trên bucket.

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

## 1. Cách `rate` và `irate` đọc counter

Giá trị counter 13.500 chỉ là tổng request từ lúc app start. Nếu 5 phút trước nó là 12.000 thì `rate(x[5m])` cho 1.500 / 300 = 5 request mỗi giây. App restart làm counter về 0, `rate` tự nhận ra và tính tiếp.

`irate(x[5m])` bỏ qua gần hết cửa sổ, chỉ lấy hai mẫu cuối. Đường vẽ thấy được gai ngắn nhưng nhảy liên tục.

## 2. Query tỉ lệ lỗi 5xx và p99 latency

```promql
# tỉ lệ lỗi 5xx
sum(rate(http_server_requests_seconds_count{status=~"5.."}[5m]))
/ sum(rate(http_server_requests_seconds_count[5m]))

# p99 latency
histogram_quantile(0.99,
  sum by (le) (rate(http_server_requests_seconds_bucket[5m])))
```

Query p99 cần Spring Boot xuất bucket: `management.metrics.distribution.percentiles-histogram.http.server.requests=true`.

Có nhiều pod thì cộng bucket trước rồi mới tính p99, như trên. Lấy p99 từng pod rồi chia trung bình sẽ ra một số vô nghĩa.

## 3. Sửa biểu đồ trống hoặc tăng vọt

- Đường bị đứt: cửa sổ quá ngắn. `rate` cần ít nhất 2 mẫu, nên đặt từ 4 lần `scrape_interval`.
- Tỉ lệ lỗi trống: chưa có series 5xx nào. Thêm `or vector(0)` vào tử số.
- Vọt lên khi một pod restart: đang lấy `rate` của `sum` qua subquery. Đổi lại thành `sum(rate(...))`.

## Câu hỏi nối tiếp

- **Chọn bucket thế nào?** Có mốc gần SLO (ví dụ 300 ms), không thì p99 nội suy lệch.
- **Summary hay histogram?** Histogram, vì gộp được nhiều pod. Summary tính sẵn percentile ở từng pod.
- **p99 đứng im ở 10 giây lúc sự cố?** Bucket lớn nhất là `le="10"`, request chậm hơn rơi vào `+Inf`. Thêm bucket vượt timeout.
- **Bẫy:** Đặt cảnh báo trên `irate` thì một gai vài giây cũng gọi người dậy lúc 3 giờ sáng.
