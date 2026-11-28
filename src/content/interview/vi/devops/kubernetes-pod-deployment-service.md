---
title: "Pod, Deployment và Service trong Kubernetes là gì? Đưa service ra ngoài cluster bằng cách nào?"
level: junior
access: free
order: 70
tags: [kubernetes, pod, service]
posts: [kubernetes-cho-backend-dev]
related: [kubernetes-readiness-liveness-probes, kubernetes-requests-limits-jvm-hpa, zero-downtime-rolling-update-graceful-shutdown]
---

## Trả lời ngắn

**Pod** là đơn vị nhỏ nhất Kubernetes lên lịch: một hoặc vài container **dùng chung network namespace** (cùng IP, `localhost`) và volume. **Deployment** quản lý ReplicaSet để luôn có **đủ N pod đúng phiên bản** và lo rolling update. **Service** là **địa chỉ ổn định** (ClusterIP + DNS) cân bằng tải tới các pod khớp label selector, vì IP pod đổi mỗi lần pod được tạo lại.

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

## Tóm tắt

- Pod: một hoặc vài container chung IP và volume.
- Deployment giữ đủ N pod, lo rolling update.
- Service: tên và IP ổn định trước các pod ready.
- Ra ngoài cluster: Ingress hoặc Gateway API.

## Câu hỏi nối tiếp

- **Deployment và StatefulSet khác gì?** StatefulSet có tên pod cố định (`db-0`), volume riêng từng pod, khởi động có thứ tự.
- **Gateway API là gì?** Thế hệ kế tiếp của Ingress, tách vai trò đội hạ tầng và đội ứng dụng.
- **Bẫy:** "Service là một process proxy." kube-proxy (iptables/IPVS) hoặc eBPF lập trình rule ở mỗi node; không có hop trung gian.

::::deep[DNS của Service và vì sao pod gọi nhau bằng tên ngắn]
Mỗi Service có bản ghi DNS `<service>.<namespace>.svc.cluster.local`. Trong cùng namespace, pod gọi `order-service` là đủ nhờ danh sách `search` trong `/etc/resolv.conf` của pod; khác namespace thì dùng `order-service.shop`. Service "headless" (`clusterIP: None`) trả thẳng IP từng pod, dùng cho StatefulSet khi client cần chọn đúng pod (ví dụ `db-0`).
::::
