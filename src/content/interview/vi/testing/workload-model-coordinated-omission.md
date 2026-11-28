---
title: "Open model và closed model trong load test khác nhau thế nào, và coordinated omission là gì?"
level: mid
access: pro
order: 100
tags: [load-test, workload-model, latency]
posts: [performance-test-load-stress-soak]
related: [p99-latency-vs-average, load-stress-soak-test-types, throughput-bottleneck-investigation]
---

## Trả lời ngắn

**Closed model** có **số user ảo cố định**, mỗi user chỉ gửi request mới **sau khi nhận phản hồi**: hệ thống chậm thì tải tự giảm. **Open model** sinh request theo **tốc độ đến cố định** (ví dụ 500 req/s) bất kể phản hồi nhanh hay chậm, giống traffic Internet thật. **Coordinated omission** là lỗi đo khi bộ tạo tải "chờ" hệ thống chậm và **bỏ qua các request lẽ ra đã gửi**, khiến latency đo được đẹp hơn thực tế rất nhiều.

## 1. Hai model khác nhau thế nào?

| Tiêu chí | Closed | Open |
|---|---|---|
| Điều khiển | Số user đồng thời | Tốc độ đến (arrival rate) |
| Hệ thống chậm | Throughput giảm, tải giảm theo | Request dồn lại, latency tăng vọt |
| Giống | App nội bộ, worker pool, batch | API công khai, web, mobile |
| k6 | `constant-vus`, `ramping-vus` | `constant-arrival-rate`, `ramping-arrival-rate` |
| Gatling | `constantConcurrentUsers` | `constantUsersPerSec` |

## 2. Coordinated omission xảy ra thế nào?

Muốn đo 100 req/s (mỗi 10 ms một request). Hệ thống **khựng 2 giây** vì GC pause.

- Tool closed model ghi **một** request 2 giây rồi chạy tiếp.
- Thực tế có **200 người** đến trong 2 giây đó, chờ trung bình 1 giây.
- Kết quả: p99 báo cáo vài chục ms, p99 thật **hơn 1 giây**.

## 3. Tránh thế nào?

- Dùng **open model** cho hệ thống hướng người dùng.
- Đo latency từ thời điểm request **lẽ ra** được gửi theo lịch, không phải lúc thực gửi (wrk2, HdrHistogram có hiệu chỉnh).
- Theo dõi **`dropped_iterations`** trong k6: thiếu VU để giữ đúng tốc độ thì số liệu không còn tin được.

```javascript
scenarios: { api: { executor: 'constant-arrival-rate', rate: 500, timeUnit: '1s',
                    duration: '10m', preAllocatedVUs: 200, maxVUs: 1000 } }
```

## 4. Chọn model nào?

Hỏi: **người dùng thật có chờ hệ thống trước khi gửi tiếp không?** Web/API: không, chọn open. Consumer đọc queue với số thread cố định: có, closed phản ánh đúng.

## Tóm tắt

- Closed: số user cố định, chờ phản hồi mới gửi tiếp.
- Open: tốc độ đến cố định, giống traffic thật.
- Coordinated omission làm latency trông tốt hơn thật.
- Hệ thống hướng người dùng: dùng open model, theo dõi `dropped_iterations`.

## Câu hỏi nối tiếp

- **Liên hệ định luật Little?** Đồng thời = throughput × latency; closed model cố định vế trái nên che latency tăng.
- **Benchmark công khai có tin được không?** Cẩn thận: nhiều tool mặc định closed model, kết quả hay dính coordinated omission.
- **Open model cần gì ở bộ tạo tải?** Đủ VU dự phòng (`maxVUs`) để giữ tốc độ khi hệ thống chậm.
- **Bẫy:** "Thêm nhiều virtual user là mô phỏng được nhiều traffic hơn." Trong closed model, user nhiều hơn vẫn bị hệ thống chậm kìm lại.
