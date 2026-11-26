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

Pod là đơn vị nhỏ nhất Kubernetes lên lịch: một hoặc vài container dùng chung network namespace (cùng IP, `localhost`) và volume. Deployment quản lý ReplicaSet để luôn có đủ N pod đúng phiên bản và lo rolling update. Service là địa chỉ ổn định (ClusterIP + DNS) cân bằng tải tới các pod khớp label selector, vì IP pod thay đổi mỗi lần pod được tạo lại.

## Giải thích sâu

### Vì sao không chạy container trực tiếp

Pod gom các container phải sống cùng nhau (app + sidecar proxy/log agent), chia sẻ IP và vòng đời. Pod là "gia súc": chết là bị thay bằng pod mới với IP mới, nên không bao giờ tạo pod lẻ trong production mà luôn qua controller (Deployment cho app stateless, StatefulSet cho thứ cần danh tính ổn định, Job/CronJob cho tác vụ chạy xong là dừng).

### Service và cách expose

| Cách | Dùng khi |
|---|---|
| `ClusterIP` (mặc định) | Gọi nội bộ: `http://order-service.shop.svc.cluster.local` |
| `NodePort` | Mở cổng 30000–32767 trên mọi node, chủ yếu thử nghiệm |
| `LoadBalancer` | Cloud cấp một load balancer L4 riêng cho mỗi service, tốn tiền nếu nhiều service |
| Ingress / Gateway API | Một cửa vào L7 chung, route theo host/path, kết thúc TLS |

Service chỉ gửi traffic tới pod đang **ready**: endpoint của pod bị gỡ khi readiness probe fail.

```yaml
kind: Service
spec:
  selector: { app: order }
  ports: [{ port: 80, targetPort: 8080 }]
```

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Deployment và StatefulSet khác gì?" — StatefulSet có tên pod cố định (`db-0`), volume riêng từng pod, khởi động có thứ tự.
- Ý ghi điểm: Gateway API là thế hệ kế tiếp của Ingress, tách vai trò hạ tầng và đội ứng dụng.
- Debug Service không vào được: `kubectl get endpoints` xem có pod nào khớp selector và ready không.
- **Hiểu lầm thường gặp:** Service là một process proxy; thực tế kube-proxy (iptables/IPVS) hoặc eBPF lập trình rule ở mỗi node, không có hop trung gian.
