---
title: "Load test, stress test và soak test khác nhau thế nào, và đặt mục tiêu cho một đợt load test ra sao?"
level: junior
access: free
order: 80
tags: [performance-test, load-test]
posts: [performance-test-load-stress-soak]
related: [p99-latency-vs-average, workload-model-coordinated-omission, throughput-bottleneck-investigation]
---

## Trả lời ngắn

Load test chạy ở mức tải **dự kiến** (kể cả giờ cao điểm) để kiểm hệ thống đạt SLO. Stress test tăng tải **vượt** mức đó tới khi hỏng, để biết giới hạn và cách hệ thống hỏng — từ chối có kiểm soát hay sập dây chuyền. Soak test giữ tải bình thường trong **nhiều giờ** để lộ lỗi tích tụ theo thời gian: memory leak, rò connection, log/đĩa đầy. Mục tiêu phải là con số cụ thể: throughput, percentile latency, error rate.

## Giải thích sâu

| Loại | Tải | Thời gian | Tìm gì |
|---|---|---|---|
| Load | mức dự kiến, peak | 15–60 phút | đạt SLO không |
| Stress | tăng dần vượt peak | tới khi hỏng | điểm gãy, cách hỏng, khả năng hồi phục |
| Spike | nhảy đột ngột | vài phút | autoscaling, queue, cold start |
| Soak | mức bình thường | 4–24 giờ | leak, GC tăng dần, pool cạn |

### Đặt mục tiêu

1. Lấy số thật từ production: request/s giờ cao điểm, tỉ lệ các endpoint, kích thước payload. Nhân hệ số dự phòng (ví dụ 2× cho sự kiện khuyến mãi).
2. Viết tiêu chí pass/fail rõ ràng, ví dụ: 1.500 req/s trong 30 phút, p95 dưới 200 ms, p99 dưới 500 ms, error rate dưới 0,1%.
3. Môi trường giống production (cấu hình, dữ liệu đủ lớn, phụ thuộc thật hoặc stub có latency thật).
4. Đưa vào CI các ngưỡng để chặn regression (k6 `thresholds`, Gatling assertions).

### Load test và JMH khác nhau

JMH là micro-benchmark: đo một đoạn code trong JVM (parser, serializer, thuật toán), xử lý warm-up JIT và dead-code elimination. Load test đo cả hệ thống qua mạng: thread pool, connection pool, DB, GC dưới tải đồng thời. Dùng JMH để so hai cách cài đặt; dùng load test để trả lời "hệ thống chịu được bao nhiêu".

## Mẹo trả lời / Câu hỏi nối tiếp

- Luôn theo dõi tài nguyên song song với kết quả: CPU, heap, GC pause, connection pool, DB.
- Kiểm cả bộ tạo tải: máy chạy k6/Gatling bị nghẽn CPU sẽ cho số liệu sai.
- **Hiểu lầm thường gặp:** chạy load test trên laptop với 10 user là đủ. Không có tải đồng thời đủ lớn và dữ liệu thật thì không lộ ra được tranh chấp lock hay pool.
