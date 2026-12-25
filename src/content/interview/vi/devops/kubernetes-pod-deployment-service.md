---
status: hidden
title: "Pod, Deployment và Service trong Kubernetes là gì? Đưa service ra ngoài cluster bằng cách nào?"
level: junior
access: pro
order: 510
subtopic: kubernetes
tier: core
tags: [kubernetes, pod, service]
posts: [kubernetes-cho-backend-dev]
related: [kubernetes-readiness-liveness-probes, kubernetes-requests-limits-jvm-hpa, zero-downtime-rolling-update-graceful-shutdown]
quiz:
  question: "Pod của service `order` bị thay liên tục và IP đổi mỗi lần. Các service khác nên gọi `order` qua đâu?"
  options:
    - "IP của pod, cập nhật vào file cấu hình sau mỗi lần deploy"
    - "Một Service: tên và IP ổn định, chuyển tới pod ready khớp label"
    - "Deployment, vì Deployment có IP cố định cho cả nhóm pod"
    - "ReplicaSet, vì nó nắm danh sách pod đang chạy và chia tải"
  answer: 1
  why: "Service cho tên DNS và ClusterIP ổn định, chọn pod theo label và chỉ gửi tới pod ready. Deployment và ReplicaSet chỉ giữ đủ số pod đúng phiên bản, không nhận traffic."
  wrong:
    - "IP pod đổi mỗi lần pod bị thay, kể cả ngoài lúc deploy, nên file cấu hình luôn chạy sau thực tế."
    - "Deployment không có IP nào. Nó chỉ giữ đủ số pod đúng phiên bản."
    - "ReplicaSet chỉ giữ đủ số pod, không có địa chỉ và không chia tải."
---

## Trả lời ngắn

**Pod** là đơn vị nhỏ nhất: một hoặc vài container **chung IP**. **Deployment** giữ **đủ N pod đúng phiên bản**. **Service** là **tên và IP ổn định** chia tải tới các pod, vì IP pod đổi liên tục.

```mermaid
flowchart TD
  I["Ingress / Gateway API"] --> S["Service: ClusterIP + DNS"]
  S -->|"label selector"| P1["Pod v2"]
  S -->|"label selector"| P2["Pod v2"]
  D["Deployment"] --> R["ReplicaSet: giữ đủ N pod"]
  R --> P1
  R --> P2
```



**3 ý phải nói:**

1. Pod chết là IP đổi.
2. Deployment giữ đủ số pod.
3. Service cho tên ổn định.

## 1. Ba thứ liên quan nhau thế nào?

Giống quán cà phê: nhân viên (pod) có thể nghỉ, người mới thay; quản lý (Deployment) luôn giữ đủ 3 người đứng quầy; số hotline (Service) không đổi dù ai đang trực.

- Pod chết thì được thay bằng pod mới với **IP mới**.
- Không tạo pod lẻ trên production; luôn qua Deployment (app không trạng thái), StatefulSet (cần danh tính ổn định) hoặc Job.

## 2. Service chọn pod thế nào?

```yaml
kind: Service
spec:
  selector: { app: order }
  ports: [{ port: 80, targetPort: 8080 }]
```

- Service chọn pod theo **label** và chỉ gửi tới pod **ready**.
- Không vào được: `kubectl get endpointslices -l kubernetes.io/service-name=order` xem có pod nào khớp label và ready không.

## 3. Mở ra ngoài bằng cách nào?

| Cách | Dùng khi |
|---|---|
| `ClusterIP` (mặc định) | gọi nội bộ trong cluster |
| `NodePort` | mở cổng trên mọi node, chủ yếu để thử |
| `LoadBalancer` | cloud cấp một load balancer riêng, tốn tiền |
| Ingress / Gateway API | một cửa vào chung, chia theo tên miền và đường dẫn |

## Câu hỏi nối tiếp

- **Gọi service khác namespace?** Dùng `order-service.shop`, hoặc đầy đủ `order-service.shop.svc.cluster.local`.
- **Khi nào chưa cần Kubernetes?** Vài service, một hai máy: Docker Compose hoặc dịch vụ container có sẵn rẻ hơn nhiều.
- **Bẫy:** "Gọi thẳng IP pod cho nhanh." IP đổi mỗi lần pod bị thay; luôn gọi qua Service.
