---
title: "Load test, stress test và soak test khác nhau thế nào, và đặt mục tiêu cho một đợt load test ra sao?"
level: mid
access: free
order: 310
subtopic: performance-tests
tags: [performance-test, load-test]
posts: [performance-test-load-stress-soak]
related: [p99-latency-vs-average, throughput-bottleneck-investigation]
quiz:
  question: "Service chạy ổn 30 phút ở tải bình thường, nhưng sau 8 tiếng thì heap đầy và hết connection. Loại test nào sinh ra để bắt lỗi này?"
  options:
    - "Load test, chạy ở tải dự kiến để kiểm SLO"
    - "Stress test, đẩy tải vượt mức tới khi hỏng"
    - "Soak test, giữ tải bình thường trong nhiều giờ"
    - "Benchmark JMH cho method chậm nhất"
  answer: 2
  why: "Lỗi tích tụ như memory leak hay rò connection chỉ lộ ra khi chạy lâu, đó là việc của soak test. Stress test tìm điểm gãy theo mức tải, không theo thời gian."
---

## Trả lời ngắn

**Load test** chạy ở tải **dự kiến** để kiểm SLO, **stress test** vượt mức tới khi hỏng để biết **giới hạn và cách hỏng**, **soak test** giữ tải thường **nhiều giờ** để lộ lỗi tích tụ. Mục tiêu phải là **con số cụ thể**.

```mermaid
flowchart TD
  G["Mục tiêu bằng số<br/>throughput, p95/p99, error rate"] --> L["Load: tải dự kiến"]
  L -->|"đạt SLO"| S["Stress: tăng tới khi gãy"]
  L -->|"đạt SLO"| K["Soak: tải thường, nhiều giờ"]
  S --> B["Điểm gãy, cách hỏng"]
  K --> X["Memory leak, rò connection"]
```

**3 ý phải nói:**

1. **Load**: mức dự kiến kể cả giờ cao điểm, kiểm có **đạt SLO** không.
2. **Stress** tìm điểm gãy và **cách hỏng** (từ chối có kiểm soát hay sập dây chuyền); **soak** tìm **lỗi tích tụ**: memory leak, rò connection, đĩa đầy.
3. Mục tiêu bằng **số**: throughput, **p95/p99** latency, error rate.

## 1. Các loại khác nhau thế nào?

| Loại | Tải | Thời gian | Tìm gì |
|---|---|---|---|
| Load | Mức dự kiến, peak | 15–60 phút | Đạt SLO không |
| Stress | Tăng dần vượt peak | Tới khi hỏng | Điểm gãy, cách hỏng, khả năng hồi phục |
| Spike | Nhảy đột ngột | Vài phút | Autoscaling, queue, cold start |
| Soak | Mức bình thường | 4–24 giờ | Leak, GC tăng dần, pool cạn |

## 2. Đặt mục tiêu thế nào?

1. **Lấy số thật từ production**: request/s giờ cao điểm, tỉ lệ endpoint, kích thước payload; nhân hệ số dự phòng (ví dụ 2× cho khuyến mãi).
2. **Tiêu chí pass/fail rõ**: 1.500 req/s trong 30 phút, p95 < 200 ms, p99 < 500 ms, error rate < 0,1%.
3. **Môi trường giống production**: cấu hình, dữ liệu đủ lớn, phụ thuộc thật hoặc stub có latency thật.
4. **Ngưỡng trong CI** để chặn regression:

```javascript
export const options = {
  thresholds: { http_req_duration: ['p(95)<200'], http_req_failed: ['rate<0.001'] },
};   // k6: vượt ngưỡng thì build fail
```

## 3. Load test khác JMH ra sao?

| Tiêu chí | JMH | Load test |
|---|---|---|
| Đo gì | Một đoạn code trong JVM | Cả hệ thống qua mạng |
| Lo được | Warm-up JIT, dead-code elimination | Thread pool, connection pool, DB, GC dưới tải đồng thời |
| Trả lời | Cách cài đặt nào nhanh hơn | Hệ thống chịu được bao nhiêu |

## Câu hỏi nối tiếp

- **Theo dõi gì song song?** CPU, heap, GC pause, connection pool, DB.
- **Bộ tạo tải có thể sai không?** Có: máy chạy k6/Gatling nghẽn CPU cho số liệu sai; kiểm cả nó.
- **Spike test để làm gì?** Xem autoscaling kịp không, queue có tràn không, cold start bao lâu.
- **Bẫy:** "Chạy trên laptop với 10 user là đủ." Không đủ tải đồng thời và dữ liệu thật thì không lộ tranh chấp lock hay pool.
