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

**Service** cho pod địa chỉ ổn định (tầng 4). **NodePort** mở cổng trên mọi node; **LoadBalancer** xin cloud một LB riêng. **Ingress** là cửa vào HTTP chung (tầng 7), chia theo **host, path**.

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

## 1. Bốn kiểu khác nhau thế nào?

Giống toà nhà: ClusterIP là số phòng nội bộ, NodePort là mở cửa hông mọi tầng, LoadBalancer là thuê riêng một cổng chính, Ingress là lễ tân chỉ đường theo tên khách hỏi.

| Kiểu | Ai gọi được | Dùng khi |
| --- | --- | --- |
| ClusterIP | trong cluster | mặc định cho service nội bộ |
| NodePort | `IP-node:30000-32767` | lab, on-premise có LB riêng |
| LoadBalancer | Internet qua LB cloud | TCP không phải HTTP |
| Ingress / Gateway | Internet, theo host, path | nhiều API HTTP |

## 2. Ingress chạy thế nào?

Object Ingress chỉ là **luật**. Phải cài **Ingress controller** (Traefik, HAProxy, controller của cloud) để đọc luật và chuyển request. Dự án ingress-nginx của cộng đồng Kubernetes đã ngừng bảo trì từ 03/2026, cluster còn dùng phải lên kế hoạch chuyển.

## 3. Gateway API hơn gì?

Là bản kế nhiệm Ingress, đã GA: tách **Gateway** (team hạ tầng giữ cổng, TLS) khỏi **HTTPRoute** (team app tự khai route), chia traffic theo trọng số cho canary mà không cần annotation riêng của từng controller.

## Câu hỏi nối tiếp

- **TLS kết thúc ở đâu?** Thường ở Ingress, cert do cert-manager tự gia hạn.
- **Spring Boot sau Ingress lấy IP client?** `server.forward-headers-strategy=framework`.
- **Bẫy:** "Tạo Ingress là chạy." Không có controller thì Ingress chỉ nằm đó, không ai đọc.
