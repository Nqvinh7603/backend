---
title: "Throughput dừng ở 800 req/s trong khi CPU của service chỉ 40%, bạn điều tra thế nào?"
level: senior
access: max
order: 320
subtopic: performance-tests
tags: [performance, bottleneck, troubleshooting]
posts: [performance-test-load-stress-soak]
related: [load-stress-soak-test-types, p99-latency-vs-average]
quiz:
  question: "Throughput đứng ở 800 req/s, latency 50 ms, CPU 40%; mỗi request giữ một connection DB suốt thời gian xử lý, pool có 40 connection. Kết luận nào hợp lý?"
  options:
    - "CPU còn dư nên tăng thread cho server là throughput tăng"
    - "800 × 0,05 = 40 request đồng thời = pool DB: pool là bottleneck"
    - "Bộ tạo tải quá mạnh nên các số đo này không đáng tin"
    - "Latency 50 ms là quá cao, cần cấp thêm CPU cho service"
  answer: 1
  why: "Theo định luật Little, request đồng thời = 800 × 0,05 s = 40, khớp kích thước pool, nên request đang xếp hàng chờ connection. CPU thấp nghĩa là đang chờ chứ không phải đang tính; thêm thread chỉ làm hàng dài hơn."
  wrong:
    - "Thread mới cũng phải chờ connection như thread cũ, nên chỉ làm hàng đợi trước pool dài thêm."
    - "Máy tạo tải chỉ đáng ngờ khi nó quá yếu. Ở đây số đo khớp nhau: 800 × 0,05 s đúng bằng 40 connection."
    - "CPU mới dùng 40% nên request không chờ CPU. Thêm core không tạo thêm connection."
---

## Trả lời ngắn

Loại trừ máy tạo tải trước. Sau đó dùng định luật Little tính số request đồng thời để tìm chỗ request đang chờ.

```mermaid
flowchart TD
  S["800 req/s, CPU 40%"] --> G["Bộ tạo tải là nút thắt?"]
  G -->|"không"| L["Little: đồng thời =<br/>throughput × latency"]
  L --> P["So với kích thước pool"]
  P --> Q["Hàng đợi tăng ở đâu?"]
```

**3 ý phải nói:**

1. CPU thấp, throughput phẳng: request đang chờ.
2. Đồng thời = throughput × latency, so với từng pool.
3. Tìm hàng đợi: pool DB, pool HTTP, lock, service phía sau.

## 1. Định luật Little: 800 req/s × 50 ms = 40 request đồng thời

Giả sử mỗi request mất 50 ms và giữ một connection DB suốt thời gian đó. Ở 800 req/s, trung bình có 800 × 0,05 = 40 request đang xử lý. Pool DB cũng có đúng 40 connection thì đã dùng hết.

Tăng tải nữa, request mới phải đợi connection. Latency tăng, throughput vẫn 800, CPU rảnh vì thread chỉ đứng chờ.

## 2. Kiểm tra từng nơi có thể có hàng đợi

Đi theo thứ tự này:

1. Máy tạo tải: k6 hay Gatling hết CPU hoặc băng thông thì con số 800 là giới hạn của nó.
2. Connection pool: `hikaricp.connections.pending` lớn hơn 0 kéo dài là thiếu connection.
3. Lock trong code: lấy vài thread dump cách nhau vài giây, tìm nhiều thread `BLOCKED` cùng một dòng.
4. Kubernetes: container có thể bị giới hạn CPU từng lúc dù trung bình chỉ 40%.

## 3. Giảm thời gian giữ connection trước khi tăng pool

Nếu mỗi request chỉ giữ connection 25 ms, cùng 40 connection đó chịu được tới 40 / 0,025 = 1.600 req/s. Muốn vậy thì tối ưu query và đưa lời gọi HTTP ra ngoài transaction.

Chỉ tăng pool khi DB còn dư sức, nếu không hàng đợi chuyển sang DB. Mỗi lần đổi một thứ rồi đo lại.

## Câu hỏi nối tiếp

- **Virtual thread có giải quyết không?** Nó gỡ giới hạn số thread, nhưng request vẫn chờ ở pool DB.
- **Nhận ra CPU bị giới hạn thế nào?** Metric `container_cpu_cfs_throttled_periods_total` tăng.
- **Bẫy:** Thấy CPU còn dư rồi thêm instance. Khi nghẽn ở DB hay một lock chung, instance mới chỉ đưa thêm request vào cùng hàng đợi.
