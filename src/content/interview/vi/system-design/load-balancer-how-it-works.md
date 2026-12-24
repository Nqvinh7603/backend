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
  wrong:
    - "Hash theo IP chỉ để client dính một server. Nó không nhìn tải, server dính request dài vẫn bị dồn."
    - "Sticky session giữ client ở một máy vì session, còn cách chia vẫn là round robin không nhìn tải."
    - "Server đầu danh sách nhận hết tải, các máy còn lại ngồi không. Đó không phải chia tải."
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

1. Health check loại máy hỏng.
2. Request dài ngắn khác nhau: least connections.
3. App stateless thì khỏi sticky session.

## 1. Một request đi qua những bước nào?

Giống quầy thu ngân siêu thị: người điều phối chỉ khách sang quầy đang mở và ít người xếp hàng.

1. DNS trỏ tên miền về LB.
2. LB lọc server qua **health check**: gọi `/actuator/health/readiness` định kỳ.
3. Chọn một server theo thuật toán, chuyển tiếp request.

## 2. Có những thuật toán nào?

| Thuật toán | Hợp khi |
|---|---|
| Round robin (lần lượt) | Server giống nhau, request đều |
| Weighted round robin | Server khác cấu hình, canary 5% |
| Least connections | Request dài ngắn rất khác nhau |
| Hash theo key | Cần cùng user vào cùng server |

Round robin chia đều **số request**, không chia đều **tải**: server dính request dài bị dồn.

## 3. LB có thành điểm chết duy nhất?

Có, nếu chỉ một máy. Chạy **cặp active–standby** hoặc dùng **LB managed** của cloud.

## Câu hỏi nối tiếp

- **Sticky session có nên dùng?** Tránh; đưa session ra Redis để LB chọn server tự do.
- **Deploy không rơi request?** Readiness fail trước, LB drain kết nối, rồi mới dừng.
- **Bẫy:** "Nginx tự kiểm sức khoẻ định kỳ." Bản mã nguồn mở chỉ kiểm bị động qua request thật.
