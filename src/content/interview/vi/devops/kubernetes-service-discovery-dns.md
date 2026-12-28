---
status: hidden
title: "Service discovery trong Kubernetes hoạt động thế nào, từ tên DNS tới pod?"
level: mid
access: pro
order: 550
subtopic: kubernetes
tags: [kubernetes, service-discovery, dns, kube-proxy]
posts: [kubernetes-cho-backend-dev]
related: [service-discovery-eureka-vs-kubernetes, kubernetes-pod-deployment-service, kubernetes-readiness-liveness-probes]
quiz:
  question: "Client gRPC gọi một Service ClusterIP có 5 pod đều ready, nhưng gần như mọi request dồn vào một pod. Vì sao?"
  options:
    - "CoreDNS luôn trả IP của cùng một pod cho mọi client"
    - "kube-proxy là proxy trung tâm bị quá tải nên chỉ chuyển tới một pod"
    - "ClusterIP cân bằng theo kết nối; gRPC giữ một kết nối HTTP/2 lâu dài"
    - "EndpointSlice chỉ giữ được một pod ready tại một thời điểm"
  answer: 2
  why: "kube-proxy/eBPF chọn pod lúc mở kết nối, mà gRPC dùng một kết nối HTTP/2 lâu dài nên mọi request đi cùng một pod; cần headless Service + client-side LB hoặc service mesh. CoreDNS trả ClusterIP chứ không trả IP pod."
  wrong:
    - "CoreDNS trả ClusterIP của Service, một IP ảo, chứ không trả IP của pod nào."
    - "kube-proxy không đứng giữa đường đi; nó chỉ cài luật mạng trên từng node."
    - "EndpointSlice liệt kê mọi pod ready, ở đây là cả 5."
---

## Trả lời ngắn

CoreDNS đổi tên Service thành ClusterIP, một IP ảo. Luật mạng trên từng node (kube-proxy hoặc eBPF) đổi IP ảo đó thành IP một pod ready.

```mermaid
flowchart TD
  A["Pod gọi http://order"] -->|"hỏi DNS"| D["CoreDNS"]
  D -->|"trả ClusterIP"| A
  A --> K["Rule kube-proxy / eBPF<br/>trên chính node đó"]
  K -->|"DNAT"| P["IP một pod ready"]
  E["EndpointSlice:<br/>pod ready khớp selector"] --> K
```

**3 ý phải nói:**

1. DNS: tên → ClusterIP.
2. Luật trên node: ClusterIP → pod.
3. Chia tải theo kết nối, không theo request.

## 1. Từ `http://order/orders` tới `10.244.3.15:8080`

Trong code chỉ có chữ `order`. Để tới đúng pod, nó qua bốn bước:

1. App tra DNS, `order` được nối đuôi thành `order.shop.svc.cluster.local`.
2. CoreDNS trả ClusterIP, ví dụ `10.96.12.7`.
3. App mở kết nối tới `10.96.12.7:80`.
4. Luật trên node chọn một pod ready và đổi đích thành `10.244.3.15:8080`.

Bước 4 diễn ra ngay trên node của người gọi, không qua proxy trung tâm. Danh sách pod lấy từ EndpointSlice do Kubernetes tự cập nhật, nên app không cần đăng ký với Eureka.

## 2. Năm pod gRPC, một pod gánh hết

Pod được chọn lúc mở kết nối. gRPC mở một kết nối HTTP/2 rồi dùng mãi, nên mọi request của client đó vào cùng một pod, bốn pod kia ngồi không.

Cách sửa ít thêm đồ nhất là Service headless (`clusterIP: None`): DNS trả IP của từng pod và client gRPC tự chia bằng `round_robin`. Nhiều service cùng gặp chuyện này thì service mesh đáng công hơn, vì nó chia theo request mà không phải sửa từng client.

## 3. Khi cái tên trỏ ra ngoài cluster

Service kiểu `ExternalName` không có pod. DNS trả về một tên miền khác, tiện để đặt tên nội bộ cho database hay API bên ngoài.

## Câu hỏi nối tiếp

- **Gọi service không được thì xem gì?** `kubectl get endpointslice`. Rỗng nghĩa là label sai hoặc chưa pod nào ready.
- **Pod chết thì sao?** Nó bị gỡ khỏi EndpointSlice, luật trên các node cập nhật theo sau vài giây.
- **Bẫy:** Tính công suất theo kiểu 5 pod thì mỗi pod nhận 20% là sai khi client giữ kết nối lâu. Con số đó chỉ gần đúng nếu mỗi request mở kết nối mới.
