---
title: "Throughput dừng ở 800 req/s trong khi CPU của service chỉ 40%, bạn điều tra thế nào?"
level: senior
access: pro
order: 110
tags: [performance, bottleneck, troubleshooting]
posts: [performance-test-load-stress-soak]
related: [load-stress-soak-test-types, workload-model-coordinated-omission, p99-latency-vs-average]
---

## Trả lời ngắn

CPU thấp mà throughput đứng yên nghĩa là request đang **chờ** chứ không phải đang tính. Kiểm theo thứ tự: **bộ tạo tải** có phải nút thắt không, rồi tìm **tài nguyên có hàng đợi tăng**: connection pool DB, pool HTTP client, thread pool server, lock, hoặc service phía sau chậm. **Định luật Little** khoanh vùng nhanh: số request đang xử lý = throughput × latency, so với kích thước từng pool.

## 1. Bước đầu loại trừ gì?

**Bộ tạo tải và mạng**: CPU/mạng của máy chạy k6/Gatling, `dropped_iterations`, giới hạn file descriptor, băng thông, load balancer. Rất nhiều "nút thắt" nằm ở đây.

## 2. Tính bằng định luật Little ra sao?

- 800 req/s × 250 ms = **200 request đồng thời**. Tomcat `max-threads=200` là pool đã đầy; request mới xếp hàng.
- Mỗi request giữ connection DB 50 ms, Hikari `maximum-pool-size=10`: tối đa **10 / 0,05 = 200 lượt/s** mỗi instance.

## 3. Tìm hàng đợi ở đâu?

- **Pool**: `hikaricp.connections.pending`, `hikaricp.connections.usage`; pool của HTTP client (Apache HttpClient mặc định chỉ 5 connection mỗi route); `executor.queued`.
- **Lock**: chụp vài thread dump cách nhau vài giây; nhiều thread `BLOCKED` trên cùng monitor hoặc `WAITING` ở `getConnection` là manh mối. JFR/async-profiler ở chế độ **wall-clock** (không phải CPU) chỉ ra chỗ chờ.
- **Phía sau**: distributed trace xem span DB/service phụ thuộc chiếm bao nhiêu; DB có lock wait, slow query, hết connection.
- **Môi trường**: **CPU throttling** do limit của Kubernetes (trung bình 40% nhưng bị bóp theo chu kỳ 100 ms), GC pause, logging đồng bộ.

## 4. Sửa thế nào?

- Tăng pool **chỉ khi tài nguyên phía sau còn dư**.
- Hiệu quả hơn: **giảm thời gian giữ tài nguyên** (query nhanh hơn, không gọi HTTP trong transaction), thêm timeout, cache, hoặc chuyển I/O sang virtual thread.
- **Mỗi lần chỉ đổi một biến**, đo lại.

## Tóm tắt

- CPU thấp, throughput phẳng: request đang chờ.
- Loại trừ bộ tạo tải trước.
- Định luật Little: đồng thời = throughput × latency, so với pool.
- Tìm hàng đợi: pool, lock, phía sau, throttling.

## Câu hỏi nối tiếp

- **Virtual thread có giải quyết được?** Gỡ được giới hạn thread pool, nhưng nút thắt chuyển sang connection pool DB.
- **Trình bày thế nào cho tốt?** Thành quy trình có giả thuyết và bằng chứng cho từng bước, không đoán mò.
- **Nhận ra CPU throttling?** Metric `container_cpu_cfs_throttled_periods_total` tăng.
- **Bẫy:** "CPU còn dư thì thêm instance là throughput tăng." Nếu nút thắt là DB hoặc một lock chung, thêm instance chỉ làm hàng đợi phía sau dài hơn.
