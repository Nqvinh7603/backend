---
title: "Load test, stress test và soak test khác nhau thế nào, và đặt mục tiêu cho một đợt load test ra sao?"
level: mid
access: pro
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
  wrong:
    - "Load test kiểm SLO ở tải dự kiến và thường chạy ngắn; service này qua 30 phút vẫn ổn nên nó không thấy lỗi."
    - "Stress test tìm điểm gãy theo mức tải. Lỗi ở đây xuất hiện theo thời gian, ngay ở tải bình thường."
    - "JMH đo tốc độ một method riêng lẻ, không thấy heap hay connection rò dần sau nhiều giờ."
---

## Trả lời ngắn

**Load**: tải dự kiến, có đạt mục tiêu không. **Stress**: tăng tới khi hỏng, tìm **giới hạn**. **Soak**: tải thường **nhiều giờ**, lộ lỗi tích tụ.

```mermaid
flowchart TD
  G["Mục tiêu bằng số<br/>throughput, p95/p99, error rate"] --> L["Load: tải dự kiến"]
  L -->|"đạt SLO"| S["Stress: tăng tới khi gãy"]
  L -->|"đạt SLO"| K["Soak: tải thường, nhiều giờ"]
  S --> B["Điểm gãy, cách hỏng"]
  K --> X["Memory leak, rò connection"]
```



**3 ý phải nói:**

1. Load kiểm mục tiêu ở tải thật.
2. Soak bắt memory leak, rò connection.
3. Mục tiêu bằng số: req/s, p95, lỗi.

## 1. Các loại khác nhau thế nào?

Giống thử một cây cầu: cho xe chạy bình thường (load), chất tải tới khi nứt (stress), cho xe chạy liên tục cả ngày (soak).

| Loại | Tải | Thời gian | Tìm gì |
|---|---|---|---|
| Load | Dự kiến, giờ cao điểm | 15–60 phút | Đạt mục tiêu không |
| Stress | Tăng vượt cao điểm | Tới khi hỏng | Điểm gãy, cách hỏng |
| Spike | Nhảy đột ngột | Vài phút | Tự mở rộng kịp không |
| Soak | Bình thường | 4–24 giờ | Leak, pool cạn dần |

## 2. Đặt mục tiêu thế nào?

- Lấy **số thật từ production** (req/s giờ cao điểm), nhân hệ số dự phòng.
- Tiêu chí rõ: 1.500 req/s trong 30 phút, **p95** (95% request nhanh hơn mức này) < 200 ms, lỗi < 0,1%.
- Gắn ngưỡng vào CI để chặn chậm đi:

```javascript
export const options = {
  thresholds: { http_req_duration: ['p(95)<200'], http_req_failed: ['rate<0.001'] },
};   // k6: vượt ngưỡng thì build fail
```

## Câu hỏi nối tiếp

- **Theo dõi gì song song?** CPU, heap, GC, connection pool, DB.
- **Máy tạo tải có thể là nút thắt?** Có; máy chạy k6 nghẽn CPU thì số liệu sai, kiểm cả nó.
- **Bẫy:** "Chạy trên laptop với 10 user là đủ." Không đủ tải đồng thời thì không lộ lock contention hay pool.
