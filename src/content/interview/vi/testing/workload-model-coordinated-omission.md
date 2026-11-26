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

Closed model có số user ảo cố định, mỗi user chỉ gửi request mới sau khi nhận phản hồi — hệ thống chậm thì tải tự giảm. Open model sinh request theo tốc độ đến cố định (ví dụ 500 req/s) bất kể phản hồi nhanh hay chậm, giống traffic Internet thật. Coordinated omission là lỗi đo khi bộ tạo tải "chờ" hệ thống chậm và bỏ qua các request lẽ ra đã được gửi, khiến latency đo được tốt hơn thực tế rất nhiều — hệ quả điển hình của closed model.

## Giải thích sâu

| | Closed | Open |
|---|---|---|
| Điều khiển | số user đồng thời | tốc độ đến (arrival rate) |
| Hệ thống chậm | throughput giảm, tải giảm theo | request dồn lại, latency tăng vọt |
| Giống | app nội bộ, worker pool, batch | API công khai, web, mobile |
| k6 | `constant-vus`, `ramping-vus` | `constant-arrival-rate`, `ramping-arrival-rate` |
| Gatling | `constantConcurrentUsers` | `constantUsersPerSec` |

### Coordinated omission

Muốn đo 100 req/s (mỗi 10 ms một request). Hệ thống khựng 2 giây vì GC pause. Closed-model tool ghi nhận **một** request 2 giây rồi tiếp tục; nhưng trong thực tế có 200 người dùng đến trong 2 giây đó, chờ trung bình 1 giây. Kết quả: p99 báo cáo vài chục ms, trong khi p99 thật hơn 1 giây.

Cách tránh:

- Dùng open model (arrival rate) cho hệ thống hướng người dùng.
- Đo latency từ thời điểm request **lẽ ra** được gửi theo lịch, không phải thời điểm thực gửi (wrk2, HdrHistogram có hiệu chỉnh).
- Theo dõi `dropped_iterations` trong k6: bộ tạo tải không đủ VU để giữ đúng tốc độ thì số liệu không còn tin được.

### Chọn model

Hỏi: người dùng thật có chờ hệ thống trước khi gửi tiếp không? Traffic web/API: không — chọn open. Consumer đọc queue với số thread cố định: có — closed phản ánh đúng.

## Mẹo trả lời / Câu hỏi nối tiếp

- Liên hệ định luật Little: số request đồng thời = throughput × latency; closed model cố định vế trái nên che giấu latency tăng.
- Ý ghi điểm: nêu rằng nhiều tool mặc định là closed model, nên kết quả benchmark công khai hay bị coordinated omission.
- **Hiểu lầm thường gặp:** thêm nhiều virtual user là mô phỏng được nhiều traffic hơn. Trong closed model, user nhiều hơn vẫn bị hệ thống chậm "kìm" lại, không tạo được áp lực như traffic thật.
