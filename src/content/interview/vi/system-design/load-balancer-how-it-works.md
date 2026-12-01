---
title: "Load balancer hoạt động thế nào, có những thuật toán chia tải nào?"
level: junior
access: free
order: 210
subtopic: building-blocks
tags: [load-balancer, health-check, sticky-session]
posts: [nguyen-tac-scalability-performance-availability, reverse-proxy-nginx-routing]
related: [l4-vs-l7-load-balancer, scale-up-vs-scale-out, service-discovery-eureka-vs-kubernetes]
quiz:
  question: "Request có thời gian xử lý rất khác nhau, từ vài ms tới vài giây. Thuật toán chia tải nào hợp hơn round robin?"
  options:
    - "Hash theo IP để mỗi client dính một server"
    - "Round robin kèm sticky session theo cookie"
    - "Least connections: gửi tới server đang ít kết nối nhất"
    - "Luôn gửi tới server đầu tiên còn khoẻ trong danh sách"
  answer: 2
  why: "Round robin chia đều số request chứ không chia đều tải, nên server dính request dài bị dồn. Least connections nhìn số request đang mở; hash và sticky chỉ để dính client vào một máy."
---

## Trả lời ngắn

**Load balancer** đứng trước một nhóm server giống nhau và **chia request cho server còn khoẻ** theo một **thuật toán**. Nó giúp **scale ngang** và tăng **availability**: máy chết bị loại khỏi danh sách.

```mermaid
flowchart TD
  C["Client"] -->|"DNS"| LB["Load balancer"]
  LB --> H{"Health check:<br/>server nào khoẻ?"}
  H -->|"thuật toán chọn"| A["Server còn khoẻ"]
  H -.->|"bị loại"| X["Server hỏng"]
```

**3 ý phải nói:**

1. **Health check** active (gọi `/actuator/health/readiness` định kỳ) và passive (request thật lỗi liên tiếp thì tạm loại).
2. **Round robin** mặc định; **least connections** khi request dài ngắn khác nhau; **hash** khi cần dính một server.
3. App **stateless** thì khỏi sticky session; bản thân **LB cũng phải dự phòng** (active–standby, LB managed, DNS/anycast).

## 1. Một request đi qua những bước nào?

1. DNS trỏ tên miền về địa chỉ của LB.
2. LB lọc danh sách server qua **health check**:
   - **Active**: tự gọi `/actuator/health/readiness` mỗi vài giây.
   - **Passive**: thấy request thật lỗi liên tiếp thì tạm loại server.
3. Chọn một server theo thuật toán, chuyển tiếp, nhận response, trả về client.

## 2. Có những thuật toán nào?

| Thuật toán | Cách chọn | Hợp khi |
|---|---|---|
| Round robin | Lần lượt A → B → C | Server giống nhau, request đều |
| Weighted round robin | Máy mạnh nhận phần lớn hơn | Server khác cấu hình, canary 5% |
| Least connections | Ít kết nối đang mở nhất | Request dài ngắn rất khác nhau |
| Power of two choices | Bốc ngẫu nhiên 2, chọn máy nhẹ hơn | Nhiều LB cùng chia, gần bằng least conn mà rẻ |
| IP hash / consistent hash | Theo IP hoặc key (`userId`) | Cần cùng client vào cùng server (cache cục bộ) |

## 3. Sticky session có nên dùng?

- Sticky (cookie của LB, IP hash) giữ user ở một server vì **session nằm trong RAM** server đó.
- Hệ quả: tải lệch, server chết là user mất session, scale in khó.
- Tốt hơn: **ứng dụng stateless**, session ở Redis hoặc token; khi đó LB chọn server tự do.

## 4. LB có thành điểm chết duy nhất không?

- Có, nếu chỉ một máy. Chạy **cặp active–standby** với IP ảo (keepalived/VRRP), hoặc dùng **LB managed của cloud** (đã nhiều node).
- Ở mức lớn hơn: nhiều LB sau **DNS** hoặc **anycast**.

## Câu hỏi nối tiếp

- **Server-side hay client-side LB?** Server-side: client gọi một địa chỉ (Nginx, ALB, Kubernetes Service). Client-side: thư viện trong client tự chọn instance (Spring Cloud LoadBalancer, gRPC).
- **Deploy làm sao không rơi request?** Readiness fail trước khi tắt, LB **drain** kết nối đang chạy, rồi mới dừng process.
- **Bẫy:** "Nginx tự kiểm sức khoẻ server định kỳ." Bản mã nguồn mở chỉ có health check **bị động** (`max_fails`, `fail_timeout`); health check chủ động là tính năng của NGINX Plus hoặc phải dùng HAProxy/Envoy.

::::deep[Kubernetes Service chia tải ra sao]
Ở chế độ iptables, kube-proxy chọn **ngẫu nhiên** một endpoint cho mỗi **kết nối mới**; chế độ IPVS hỗ trợ round robin, least connection và vài thuật toán khác. Cả hai đều ở L4, nên kết nối sống lâu (HTTP/2, gRPC, pool keep-alive) dính vào pod đã chọn. Cần chia theo request thì dùng LB L7 hoặc service mesh.
::::
