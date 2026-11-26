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

CPU thấp mà throughput đứng yên nghĩa là request đang **chờ** một thứ gì đó chứ không phải đang tính toán. Tôi kiểm theo thứ tự: bộ tạo tải có phải nút thắt không, rồi tìm tài nguyên có hàng đợi tăng — connection pool DB, pool HTTP client, thread pool của server, lock, hoặc service phía sau chậm. Định luật Little giúp khoanh vùng nhanh: số request đang xử lý = throughput × latency, so với kích thước từng pool.

## Giải thích sâu

### Bước 1: loại trừ bộ tạo tải và mạng

CPU/mạng của máy chạy k6/Gatling, `dropped_iterations`, giới hạn file descriptor, băng thông, load balancer. Rất nhiều "nút thắt" thực ra nằm ở đây.

### Bước 2: tính bằng định luật Little

800 req/s × 250 ms = 200 request đồng thời. Nếu Tomcat có `max-threads=200` thì pool đã đầy, request mới xếp hàng ở acceptor. Nếu mỗi request giữ connection DB 50 ms và Hikari `maximum-pool-size=10`, tối đa là 10 / 0,05 = 200 lượt/s mỗi instance.

### Bước 3: tìm hàng đợi

- **Pool**: `hikaricp.connections.pending`, `hikaricp.connections.usage`; pool connection của HTTP client (mặc định Apache HttpClient chỉ 5 connection mỗi route); `executor.queued`.
- **Lock**: chụp vài thread dump cách nhau vài giây; nhiều thread `BLOCKED` trên cùng monitor hoặc `WAITING` ở `getConnection` là manh mối. JFR/async-profiler ở chế độ wall-clock (không phải CPU) chỉ ra chỗ chờ.
- **Phía sau**: distributed trace để xem span DB/service phụ thuộc chiếm bao nhiêu; DB có lock wait, slow query, hết connection.
- **Môi trường**: CPU throttling do Kubernetes limit (40% trung bình nhưng bị throttle theo chu kỳ 100 ms), GC pause, logging đồng bộ.

### Bước 4: sửa và đo lại

Tăng pool chỉ khi tài nguyên phía sau còn dư; thường hiệu quả hơn là giảm thời gian giữ tài nguyên (query nhanh hơn, không gọi HTTP trong transaction), thêm timeout, cache, hoặc chuyển I/O sang bất đồng bộ / virtual thread. Mỗi lần chỉ đổi một biến.

## Mẹo trả lời / Câu hỏi nối tiếp

- Trình bày thành quy trình có giả thuyết và bằng chứng, không đoán mò.
- Hỏi tiếp: virtual thread giải quyết được không? Gỡ được giới hạn thread pool, nhưng nút thắt chuyển sang connection pool DB.
- **Hiểu lầm thường gặp:** CPU còn dư thì thêm instance là throughput tăng. Nếu nút thắt là DB hoặc một lock chung, thêm instance chỉ làm hàng đợi phía sau dài hơn.
