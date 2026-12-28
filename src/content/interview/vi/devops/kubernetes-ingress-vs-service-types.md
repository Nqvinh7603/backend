---
status: hidden
title: "Ingress khác Service NodePort và LoadBalancer thế nào? Có 10 service HTTP thì mở ra ngoài ra sao?"
level: mid
access: pro
order: 530
subtopic: kubernetes
tags: [kubernetes, ingress, gateway-api, service]
posts: [kubernetes-cho-backend-dev-phan-2, kubernetes-cho-backend-dev]
related: [kubernetes-pod-deployment-service, kubernetes-service-discovery-dns, nginx-in-front-of-spring-boot]
quiz:
  question: "Team có 10 API HTTP trên cloud, mỗi cái đang là Service `type: LoadBalancer`. Đề xuất nào hợp lý nhất?"
  options:
    - "Đổi hết sang NodePort để mở thẳng cổng trên từng node"
    - "Giữ nguyên, mỗi service một load balancer là cách chuẩn duy nhất"
    - "Gộp 10 service vào một Deployment để chỉ cần một Service"
    - "Một Ingress hoặc Gateway chia theo host và path, các Service để ClusterIP"
  answer: 3
  why: "Mỗi LoadBalancer là một load balancer cloud tính tiền riêng. Một cửa vào HTTP chung chia theo host, path và giữ TLS ở một chỗ; NodePort mở cổng lạ trên mọi node."
  wrong:
    - "Client phải biết IP node và một cổng lạ cho từng API. NodePort cũng không lo TLS hay chia theo host, path."
    - "Mỗi Service LoadBalancer là một load balancer cloud tính tiền riêng. Ingress cho cả 10 API dùng chung một cái."
    - "Mười API là mười ứng dụng khác nhau, cần deploy và scale riêng. Gộp Deployment không giải quyết đường vào."
---

## Trả lời ngắn

Service cho pod địa chỉ ổn định ở tầng 4. NodePort mở cổng trên mọi node, LoadBalancer xin cloud một LB riêng. Ingress là cửa vào HTTP chung ở tầng 7, chia theo host và path.

```mermaid
flowchart TD
  U["Client"] --> LB["Một load balancer"]
  LB --> G["Ingress / Gateway<br/>TLS, host, path"]
  G -->|"/orders"| S1["Service orders<br/>ClusterIP"]
  G -->|"/users"| S2["Service users<br/>ClusterIP"]
```

**3 ý phải nói:**

1. Service tầng 4, Ingress tầng 7.
2. Nhiều API HTTP: một cửa vào.
3. Ingress cần controller.

## 1. Dùng một Ingress cho nhiều API HTTP

Có mười API, để cả mười Service `type: LoadBalancer` thì cloud tạo mười load balancer, tính tiền từng cái, TLS cũng phải lo ở mười chỗ. Đổi sang NodePort thì client phải gọi IP của node với một cổng trong khoảng 30000 tới 32767, không có TLS và không chia được theo path.

Với API HTTP, để mười Service là ClusterIP, loại mặc định và chỉ gọi được trong cluster. Đặt một Ingress hoặc Gateway phía trước: `/orders` đi một đường, `/users` đi đường khác, TLS nằm một chỗ.

LoadBalancer vẫn cần cho thứ không nói HTTP, ví dụ một broker TCP. NodePort hợp với lab, hoặc on-premise đã có LB riêng.

## 2. Vai trò của Ingress controller

Object Ingress chỉ là luật lưu trong cluster. Ingress controller (Traefik, HAProxy, controller của cloud) đọc luật đó và chuyển request, nên phải cài nó trước.

Dự án ingress-nginx của cộng đồng Kubernetes đã ngừng bảo trì từ 03/2026. Cluster còn dùng thì phải lên kế hoạch chuyển, vì lỗ hổng mới không còn ai vá.

## 3. Chọn Gateway API cho cluster mới

Đây là bản kế nhiệm Ingress, đã GA. Team hạ tầng giữ `Gateway` với cổng và TLS, team app tự khai `HTTPRoute` cho service của mình. Chia 90/10 cho canary viết thẳng bằng trọng số trong route; với Ingress phải nhờ annotation riêng của từng controller.

## Câu hỏi nối tiếp

- **TLS kết thúc ở đâu?** Thường ở Ingress, cert do cert-manager tự gia hạn.
- **Spring Boot sau Ingress lấy IP client?** `server.forward-headers-strategy=framework`.
- **Bẫy:** Quên cài controller thì `kubectl apply` Ingress vẫn báo thành công, nhưng không request nào vào được.
