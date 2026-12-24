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

CPU thấp mà throughput đứng yên: request đang **chờ**, không phải đang tính. Loại trừ **máy tạo tải**, rồi dùng **định luật Little** tìm **hàng đợi**.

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

## 1. Định luật Little nói gì?

Giống quầy thu ngân: số khách đang đứng = khách đến mỗi phút × thời gian mỗi người.

- 800 req/s × 0,05 giây = **40 request cùng lúc**.
- Pool DB có đúng 40 connection: request mới phải **xếp hàng chờ**, CPU vẫn rảnh.

## 2. Tìm hàng đợi ở đâu?

- **Máy tạo tải**: k6/Gatling hết CPU hay băng thông thì số liệu sai.
- **Pool**: `hikaricp.connections.pending` > 0 là đang chờ connection DB.
- **Lock**: vài thread dump cách nhau vài giây; nhiều thread `BLOCKED` cùng chỗ là manh mối.
- **Kubernetes**: CPU bị bóp theo limit dù trung bình chỉ 40%.

## 3. Sửa thế nào?

- Tăng pool **chỉ khi phía sau còn dư** (DB chịu thêm được).
- Tốt hơn: **giữ tài nguyên ngắn hơn**, như query nhanh hơn, không gọi HTTP trong transaction.
- **Mỗi lần đổi một thứ**, đo lại.

## Câu hỏi nối tiếp

- **Virtual thread có giải quyết không?** Gỡ giới hạn thread, nhưng nút thắt chuyển sang pool DB.
- **Nhận ra CPU bị bóp thế nào?** Metric `container_cpu_cfs_throttled_periods_total` tăng.
- **Bẫy:** "CPU còn dư thì thêm instance là nhanh hơn." Bottleneck là DB hay lock chung thì hàng đợi chỉ dài thêm.
