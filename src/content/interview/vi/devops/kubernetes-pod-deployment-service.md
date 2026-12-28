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

Pod gồm một hay vài container chung IP. Deployment giữ đủ số pod đúng phiên bản. Service cho một tên và IP cố định để gọi tới các pod đó.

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

1. Pod bị thay là IP đổi.
2. Deployment giữ đủ số pod.
3. Service cho tên ổn định.

## 1. ReplicaSet tự tạo lại pod bị xoá

`kubectl delete pod` xong, vài giây sau đã có pod khác thế chỗ. ReplicaSet do Deployment tạo ra thấy thiếu một pod nên dựng thêm cho đủ. Pod mới có tên mới và IP mới, nên ai đang giữ IP cũ sẽ gọi không được.

Vì vậy trên production đừng tạo pod lẻ, nó chết là không ai dựng lại. App không giữ trạng thái thì dùng Deployment, cần tên và ổ đĩa cố định thì StatefulSet, chạy một lần rồi thôi thì Job.

## 2. Service tìm pod bằng label

```yaml
kind: Service
spec:
  selector: { app: order }
  ports: [{ port: 80, targetPort: 8080 }]
```

Service này nhận ở cổng 80, chuyển tới cổng 8080 của các pod có label `app: order`, và chỉ chọn pod đã ready. Gọi không được thì xem danh sách pod nó đang thấy:

```bash
kubectl get endpointslices -l kubernetes.io/service-name=order
```

Danh sách rỗng nghĩa là label không khớp, hoặc chưa pod nào ready.

## 3. Mở service ra ngoài bằng Ingress, LoadBalancer, NodePort

Kiểu mặc định `ClusterIP` chỉ gọi được từ bên trong. Với API HTTP, mình chọn Ingress hoặc Gateway API: một cửa vào chung, chia theo tên miền và đường dẫn cho nhiều service.

`LoadBalancer` xin cloud cấp riêng một load balancer cho từng service, nên càng nhiều service càng tốn tiền. `NodePort` mở một cổng trên mọi node, chủ yếu để thử.

## Câu hỏi nối tiếp

- **Gọi service khác namespace thế nào?** Dùng `order.shop`, hoặc đầy đủ `order.shop.svc.cluster.local`, với `shop` là namespace.
- **Khi nào chưa cần Kubernetes?** Vài service trên một hai máy thì Docker Compose hoặc dịch vụ container có sẵn rẻ hơn nhiều.
- **Bẫy:** Ghi IP pod vào file cấu hình thì hôm nay chạy, lần thay pod kế tiếp là đứt. Luôn gọi qua tên Service.
