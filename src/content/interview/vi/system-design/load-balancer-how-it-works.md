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
    - "Hash theo IP để mỗi client gắn với một server"
    - "Round robin kèm sticky session theo cookie"
    - "Least connections: gửi tới server đang ít kết nối nhất"
    - "Luôn gửi tới server đầu tiên còn khoẻ trong danh sách"
  answer: 2
  why: "Round robin chia đều số request chứ không chia đều tải, nên server gặp request dài bị dồn việc. Least connections nhìn số request đang mở; hash và sticky chỉ để gắn client với một máy."
  wrong:
    - "Hash theo IP chỉ để gắn client với một server. Nó không nhìn tải, server gặp request dài vẫn bị dồn việc."
    - "Sticky session giữ client ở một máy vì session, còn cách chia vẫn là round robin không nhìn tải."
    - "Server đầu danh sách nhận hết tải, các máy còn lại không có việc. Đó không phải chia tải."
---

## Trả lời ngắn

Load balancer (LB) đứng trước một nhóm server giống nhau và chuyển mỗi request tới một server còn khoẻ. Nhờ vậy thêm được máy khi tải tăng, và máy chết bị loại ra.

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

## 1. Đường đi của request qua load balancer

Trình duyệt hỏi DNS và nhận địa chỉ của LB, nó không biết phía sau có mấy server. LB định kỳ gọi `/actuator/health/readiness` trên từng máy, máy nào fail nhiều lần liên tiếp thì bị loại khỏi danh sách. Request tới, LB chọn một máy còn lại rồi chuyển tiếp.

## 2. Chọn round robin hay least connections

Round robin chia lần lượt, hợp khi server giống nhau và request tốn thời gian gần bằng nhau. Server khác cấu hình, hoặc muốn đưa 5% request vào bản canary, thì gắn trọng số (weighted round robin).

Khi request vài ms lẫn với request vài giây, nên chọn least connections. Round robin chia đều số request, nhưng có máy nhận toàn request dài và bị dồn. Least connections chọn máy đang ít kết nối nhất nên tránh được. Hash theo key chỉ dùng khi cùng một user phải vào cùng một server.

## 3. Load balancer chỉ có một máy thì hỏng là ngừng cả hệ thống

Các server phía sau vẫn khoẻ nhưng không còn đường vào. Tự vận hành thì chạy cặp active-standby để máy dự phòng nhận thay. Trên cloud thì dùng LB managed.

## Câu hỏi nối tiếp

- **Có nên dùng sticky session?** Nên tránh. Đưa session ra Redis để LB chọn server nào cũng được.
- **Deploy sao cho không rơi request?** Cho readiness fail trước, chờ LB ngừng gửi và request đang chạy xong, rồi mới tắt app.
- **Bẫy:** Nginx mã nguồn mở không tự gọi health check định kỳ. Nó chỉ biết server hỏng khi request thật bị lỗi, nên vẫn có người dùng gặp lỗi trước.
