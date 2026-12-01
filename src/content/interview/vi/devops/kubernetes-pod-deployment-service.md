---
title: "Pod, Deployment và Service trong Kubernetes là gì? Đưa service ra ngoài cluster bằng cách nào?"
level: junior
access: free
order: 410
subtopic: kubernetes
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
---

## Trả lời ngắn

**Pod** là đơn vị nhỏ nhất được lên lịch: một hoặc vài container **chung IP và volume**. **Deployment** giữ **đủ N pod đúng phiên bản** qua ReplicaSet và lo rolling update. **Service** là **tên và IP ổn định** cân bằng tải tới các pod khớp label, vì IP pod đổi liên tục.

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

1. **Pod**: một hoặc vài container dùng chung **network namespace** (`localhost`) và volume; pod chết là IP đổi.
2. **Deployment** quản lý ReplicaSet: tự thay pod chết, **rolling update** và rollback.
3. **Service** chỉ gửi tới pod **ready** khớp selector; ra ngoài cluster dùng **Ingress hoặc Gateway API**.

## 1. Vì sao không chạy container trực tiếp?

- Pod gom các container **phải sống cùng nhau** (app + sidecar proxy/log agent), chung IP và vòng đời.
- Pod là "gia súc": chết là bị thay bằng pod mới với **IP mới**.
- Không tạo pod lẻ trên production; luôn qua controller:
  - **Deployment**: app stateless.
  - **StatefulSet**: cần danh tính ổn định.
  - **Job/CronJob**: tác vụ chạy xong thì dừng.

## 2. Expose service bằng cách nào?

| Cách | Dùng khi |
|---|---|
| `ClusterIP` (mặc định) | Gọi nội bộ: `http://order-service.shop.svc.cluster.local` |
| `NodePort` | Mở cổng 30000–32767 trên mọi node, chủ yếu thử nghiệm |
| `LoadBalancer` | Cloud cấp một LB L4 riêng mỗi service, tốn tiền nếu nhiều service |
| Ingress / Gateway API | Một cửa vào L7 chung, route theo host/path, kết thúc TLS |

## 3. Service chọn pod thế nào?

```yaml
kind: Service
spec:
  selector: { app: order }
  ports: [{ port: 80, targetPort: 8080 }]
```

- Chỉ gửi traffic tới pod đang **ready**: readiness probe fail thì endpoint bị gỡ.
- Không vào được: `kubectl get endpoints` xem có pod nào **khớp selector và ready** không.

## Câu hỏi nối tiếp

- **Deployment và StatefulSet khác gì?** StatefulSet có tên pod cố định (`db-0`), volume riêng từng pod, khởi động có thứ tự.
- **Gateway API là gì?** Thế hệ kế tiếp của Ingress, tách vai trò đội hạ tầng và đội ứng dụng.
- **Kubernetes khác Docker thế nào?** Docker build image và chạy container trên **một máy**; Kubernetes **điều phối** container trên cả cluster: tự thay pod chết, scale, rolling update, discovery. Từ 1.24 Kubernetes không dùng Docker Engine làm runtime nữa mà dùng containerd/CRI-O; image build bằng Docker vẫn chạy vì cùng chuẩn OCI.
- **Ingress chỉ là YAML thì ai chạy nó?** Một **Ingress controller** (Traefik, HAProxy, Envoy Gateway, controller của cloud như AWS Load Balancer Controller) đọc rule và làm reverse proxy L7. Dự án cộng đồng **ingress-nginx đã ngừng phát triển từ tháng 3/2026**; cluster mới nên chọn controller khác hoặc đi thẳng Gateway API.
- **`kubectl apply` thành công là deploy xong?** Chưa: apply chỉ ghi spec mong muốn; phải chờ `kubectl rollout status` và xem readiness.
- **Bẫy:** "Service là một process proxy." kube-proxy (iptables/IPVS) hoặc eBPF lập trình rule ở mỗi node; không có hop trung gian.

::::deep[DNS của Service và vì sao pod gọi nhau bằng tên ngắn]
Mỗi Service có bản ghi DNS `<service>.<namespace>.svc.cluster.local`. Trong cùng namespace, pod gọi `order-service` là đủ nhờ danh sách `search` trong `/etc/resolv.conf` của pod; khác namespace thì dùng `order-service.shop`. Service "headless" (`clusterIP: None`) trả thẳng IP từng pod, dùng cho StatefulSet khi client cần chọn đúng pod (ví dụ `db-0`).
::::

::::deep[Khi nào chưa cần Kubernetes, và một request đi qua Ingress thế nào]
**Chưa cần Kubernetes** khi chỉ có vài service, traffic ổn định, một hai máy, đội chưa có người lo vận hành: Docker Compose, một PaaS hoặc dịch vụ container managed (Cloud Run, ECS) rẻ hơn nhiều. **Đáng dùng** khi có hàng chục service, cần autoscale, tự hồi phục khi node chết, nhiều đội deploy song song, cần RBAC và NetworkPolicy. Production gần như luôn chọn bản managed (EKS, GKE, AKS) để khỏi tự vận hành control plane và etcd.

Đường đi của `https://api.shop.vn/orders`:

```text
DNS → LB của cloud (L4) → pod Ingress controller → khớp host + path
    → Service order (ClusterIP) → một pod order đang ready
```

Một LB cho mọi service HTTP thay vì mỗi service một LB `type: LoadBalancer`; TLS, redirect HTTPS, rewrite path đặt ở một chỗ.
::::

::::deep[Đủ bộ để chạy production, và thiếu thành phần nào thì hỏng gì]
| Thành phần | Trả lời câu hỏi |
|---|---|
| Namespace | Service thuộc đội/môi trường nào, quota bao nhiêu |
| ConfigMap / Secret | Cấu hình và mật khẩu lấy từ đâu (không nằm trong image) |
| requests/limits | Pod cần bao nhiêu CPU, RAM để scheduler xếp chỗ |
| HPA | Bao giờ tăng giảm số pod |
| PodDisruptionBudget | Lúc drain node được tắt tối đa mấy pod |
| ServiceAccount, NetworkPolicy | Pod được gọi API nào, ai được gọi tới pod |

- **Không readiness probe**: pod nhận traffic khi app chưa khởi động xong, mỗi lần deploy lỗi 502.
- **Không requests**: scheduler xếp pod lung tung, HPA theo CPU không tính được.
- **Không PDB**: drain node có thể tắt cùng lúc mọi pod của service.
- **Secret ghi thẳng trong YAML trên Git**: base64 không phải mã hoá; dùng External Secrets, Sealed Secrets hoặc secret manager của cloud.

Image dùng tag bất biến (`order:1.4.0`), không dùng `latest`. Có HPA thì bỏ `replicas` khỏi Deployment trong Git, nếu không mỗi lần apply sẽ đặt lại số pod. Đổi ConfigMap dạng biến môi trường phải rollout lại; nhiều môi trường thì Helm hoặc Kustomize, deploy bằng GitOps (Argo CD, Flux).
::::
