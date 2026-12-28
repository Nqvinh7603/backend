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

Load test chạy tải dự kiến để kiểm mục tiêu. Stress test tăng tải tới khi hỏng, tìm giới hạn. Soak test giữ tải thường nhiều giờ để lộ lỗi tích tụ.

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

## 1. Đặt ngưỡng p95 và tỉ lệ lỗi cho load test

Mục tiêu "chịu tải tốt" không cho biết khi nào là đạt. Lấy số từ production: giờ cao điểm 1.000 req/s, nhân dự phòng 1,5 thành 1.500 req/s, giữ trong 30 phút. Rồi ghi ngưỡng vào script k6:

```javascript
export const options = {
  thresholds: { http_req_duration: ['p(95)<200'], http_req_failed: ['rate<0.001'] },
};   // k6: vượt ngưỡng thì build fail
```

`p(95)<200` nghĩa là 95% request phải xong trong 200 ms. Chạy script này trong CI thì bản nào làm chậm đi sẽ bị chặn.

## 2. Stress test tìm mức tải làm service hỏng

Load test đạt rồi thì tăng tải dần qua 1.500 req/s tới khi hỏng, ghi lại mức tải và cách hỏng. Trả 503 rồi tự hồi phục là chấp nhận được; treo tới khi có người restart thì phải sửa. Spike test cũng vượt tải, nhưng tăng vọt trong vài phút để xem autoscaling có kịp không.

## 3. Soak test chạy 4–24 giờ để lộ leak

Có service chạy ổn 30 phút ở tải bình thường, sau 8 tiếng thì heap đầy và hết connection. Mỗi request chỉ rò một ít nên test ngắn không thấy. Khi chạy soak, xem mức heap còn lại sau mỗi lần GC: nếu nó cứ tăng dần thì nhiều khả năng có leak.

## Câu hỏi nối tiếp

- **Theo dõi gì trong lúc chạy?** CPU, heap, GC, connection pool và DB.
- **Máy tạo tải có thể là nút thắt không?** Có. Máy chạy k6 hết CPU thì số đo sai, nên theo dõi cả nó.
- **Bẫy:** Chạy 10 user ảo trên laptop, mỗi request 200 ms, chỉ tạo tối đa 50 req/s. Mức đó chưa đủ để lộ lock contention hay cạn pool.
