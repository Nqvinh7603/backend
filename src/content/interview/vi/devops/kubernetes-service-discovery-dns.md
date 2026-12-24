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

**CoreDNS** đổi tên Service thành **ClusterIP** (một IP ảo); luật mạng trên **từng node** (kube-proxy hoặc eBPF) đổi IP ảo đó sang IP một pod **ready**. Không có proxy đứng giữa, và không cần Eureka.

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

## 1. Một lời gọi `http://order/orders` đi qua đâu?

Giống gọi số tổng đài: bạn bấm một số chung (ClusterIP), tổng đài tự nối máy tới một nhân viên đang rảnh (pod ready).

1. App tra DNS `order`, thành `order.shop.svc.cluster.local`.
2. **CoreDNS** trả ClusterIP, ví dụ `10.96.12.7`.
3. App mở kết nối tới `10.96.12.7:80`.
4. Luật trên node **chọn một pod ready**, đổi đích thành `10.244.3.15:8080`.

## 2. Các kiểu Service khác nhau thế nào?

| Kiểu | DNS trả về | Dùng khi |
|---|---|---|
| ClusterIP | một IP ảo | gọi nội bộ thông thường |
| Headless (`clusterIP: None`) | IP **từng pod** | StatefulSet, client tự chọn pod |
| ExternalName | tên miền khác | đặt tên nội bộ cho dịch vụ ngoài |

## 3. Bẫy hay gặp ở production?

Pod được chọn **lúc mở kết nối**. gRPC dùng **một kết nối HTTP/2 lâu dài**, nên mọi request dồn vào một pod dù có 5 pod. Sửa: Service headless + client tự chia tải, hoặc service mesh.

## Câu hỏi nối tiếp

- **Gọi service không được?** Kiểm `kubectl get endpointslice`: rỗng nghĩa là label sai hoặc pod chưa ready.
- **Pod chết thì sao?** Bị gỡ khỏi danh sách, luật trên mọi node cập nhật sau vài giây.
- **Bẫy:** "Có 5 pod thì mỗi pod nhận 20% request." Chỉ đúng khi mỗi request mở kết nối mới.
