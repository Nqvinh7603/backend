---
title: "Làm sao deploy Spring Boot trên Kubernetes không rơi request nào? Mỗi lần deploy thấy lỗi 502 thì điều tra gì?"
level: senior
access: pro
order: 180
tags: [kubernetes, rolling-update, graceful-shutdown]
posts: [chien-luoc-deploy-rolling-blue-green-canary, twelve-factor-app]
related: [kubernetes-readiness-liveness-probes, blue-green-vs-canary-deployment, nginx-upstream-keepalive-buffering-retry]
---

## Trả lời ngắn

Phải đúng ở cả hai đầu vòng đời pod. Lúc lên: chỉ nhận traffic khi readiness thật sự sẵn sàng, rollout trong giới hạn `maxSurge`/`maxUnavailable`. Lúc xuống: JVM nhận được SIGTERM (`ENTRYPOINT` dạng exec), có `preStop` sleep vài giây để endpoint và load balancer kịp gỡ pod, bật graceful shutdown để xử lý xong request đang chạy, và `terminationGracePeriodSeconds` đủ dài. Lỗi 502 mỗi lần deploy gần như luôn do một trong các điểm này.

## Giải thích sâu

### Vì sao cần preStop

Khi pod bị xoá, kubelet gửi SIGTERM và control plane gỡ endpoint **song song**. Ingress/kube-proxy cập nhật chậm vài giây, nên trong khoảng đó request vẫn tới pod đã đóng listener → 502/connection refused.

```yaml
spec:
  terminationGracePeriodSeconds: 45
  containers:
    - name: app
      lifecycle:
        preStop:
          sleep: { seconds: 10 }   # K8s 1.30+ (GA 1.34), bản cũ: exec sleep
```

```properties
server.shutdown=graceful
spring.lifecycle.timeout-per-shutdown-phase=25s
```

Tổng preStop + thời gian shutdown phải nhỏ hơn grace period, nếu không pod bị SIGKILL (exit 137).

### Checklist điều tra 502

1. Đối chiếu thời điểm lỗi với event `Killing`, `Readiness probe failed` của pod.
2. Lúc khởi động: readiness có phản ánh đã sẵn sàng thật (connection pool, cache warm-up) không; cân nhắc `minReadySeconds`.
3. Lúc tắt: SIGTERM có tới JVM không (shell form nuốt tín hiệu), có preStop không.
4. Keep-alive: proxy giữ connection tới pod cũ; idle timeout của proxy phải ngắn hơn của ứng dụng, nếu không proxy gửi vào connection backend vừa đóng.
5. Rollout: `maxUnavailable: 0`, `maxSurge: 1` để luôn đủ capacity.

### Disruption ngoài deploy

PodDisruptionBudget giới hạn số pod bị gỡ cùng lúc khi drain node, nâng cấp cluster. Nó không áp dụng cho rollout của Deployment hay pod bị OOM. Đặt sai (`minAvailable` bằng số replica, hoặc 1 replica với `maxUnavailable: 0`) làm drain treo vĩnh viễn.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý ghi điểm: giải thích được race giữa SIGTERM và gỡ endpoint; đó là phần đa số ứng viên bỏ sót.
- Consumer Kafka/job nền cũng phải dừng nhận việc mới và commit offset khi tắt.
- Đo bằng load test liên tục trong lúc rollout: số lỗi phải bằng 0.
- **Hiểu lầm thường gặp:** chỉ cần readiness probe là đủ zero-downtime; tắt pod mới là nơi phần lớn lỗi xảy ra.
