---
title: "Làm sao deploy Spring Boot trên Kubernetes không rơi request nào? Mỗi lần deploy thấy lỗi 502 thì điều tra gì?"
level: senior
access: pro
order: 640
subtopic: delivery
tags: [kubernetes, rolling-update, graceful-shutdown]
posts: [chien-luoc-deploy-rolling-blue-green-canary, twelve-factor-app, spring-boot-auto-configuration-va-vong-doi]
related: [kubernetes-readiness-liveness-probes, blue-green-vs-canary-deployment, nginx-in-front-of-spring-boot, spring-bean-lifecycle-beanpostprocessor]
quiz:
  question: "Mỗi lần rolling deploy vẫn có vài lỗi 502 dù đã bật `server.shutdown=graceful`. Thiếu bước nào hay gặp nhất?"
  options:
    - "Liveness probe quá lỏng nên pod mới nhận traffic quá sớm"
    - "`preStop` sleep để endpoint kịp gỡ pod trước khi JVM nhận SIGTERM"
    - "PodDisruptionBudget, vì nó bảo vệ pod trong lúc rollout"
    - "Tăng `maxUnavailable` để pod cũ được tắt nhanh hơn"
  answer: 1
  why: "Endpoint và load balancer cập nhật chậm vài giây, nên pod đang tắt vẫn nhận request; `preStop` sleep chờ việc gỡ xong. PDB chỉ áp dụng khi drain node, không áp dụng cho rollout."
---

## Trả lời ngắn

Phải đúng ở **cả hai đầu vòng đời pod**: **lúc lên** chỉ nhận traffic khi readiness thật sự sẵn sàng; **lúc xuống** chạy **`preStop` sleep** để endpoint kịp gỡ pod, rồi JVM mới nhận SIGTERM và **graceful shutdown** trong `terminationGracePeriodSeconds`.

```mermaid
sequenceDiagram
  participant K as Kubernetes
  participant E as Endpoint, LB
  participant P as Pod JVM
  K->>E: gỡ pod, cập nhật chậm vài giây
  K->>P: preStop sleep 10 s
  K->>P: SIGTERM, graceful shutdown
  P-->>K: xong trước grace period
```

**3 ý phải nói:**

1. **Lên**: readiness phản ánh sẵn sàng thật, rollout `maxUnavailable: 0`, `maxSurge: 1`.
2. **Xuống**: `ENTRYPOINT` dạng exec để **SIGTERM tới JVM**, **preStop sleep**, `server.shutdown=graceful`; **preStop + shutdown < grace period**, không thì SIGKILL.
3. **PodDisruptionBudget** bảo vệ lúc drain node, **không áp dụng** cho rollout; 502 khi deploy gần như luôn do các điểm trên.

## 1. Vì sao cần preStop?

- Khi xoá pod, kubelet gửi SIGTERM và control plane gỡ endpoint **song song**.
- Ingress/kube-proxy cập nhật **chậm vài giây**: trong lúc đó request vẫn tới pod đã đóng listener → **502/connection refused**.

```yaml
spec:
  terminationGracePeriodSeconds: 45
  containers:
    - name: app
      lifecycle:
        preStop:
          sleep: { seconds: 10 }   # K8s 1.30+ (GA 1.34); bản cũ: exec sleep
```

```properties
server.shutdown=graceful
spring.lifecycle.timeout-per-shutdown-phase=25s
```

**preStop + thời gian shutdown < grace period**, nếu không pod bị SIGKILL (exit 137).

## 2. Checklist điều tra 502 khi deploy?

1. Đối chiếu thời điểm lỗi với event `Killing`, `Readiness probe failed`.
2. **Lúc lên**: readiness có phản ánh sẵn sàng thật (connection pool, cache warm-up) không; cân nhắc `minReadySeconds`.
3. **Lúc xuống**: SIGTERM có tới JVM không (shell form nuốt tín hiệu), có preStop không.
4. **Keep-alive**: idle timeout của proxy phải **ngắn hơn** của ứng dụng.
5. **Rollout**: `maxUnavailable: 0`, `maxSurge: 1` để luôn đủ capacity.

## 3. Disruption ngoài deploy?

- **PodDisruptionBudget** giới hạn số pod bị gỡ cùng lúc khi drain node, nâng cấp cluster.
- **Không áp dụng** cho rollout của Deployment hay pod bị OOM.
- Đặt sai (`minAvailable` bằng số replica, hoặc 1 replica với `maxUnavailable: 0`) làm **drain treo vĩnh viễn**.

## Câu hỏi nối tiếp

- **Consumer Kafka/job nền khi tắt?** Dừng nhận việc mới, xử lý xong việc đang làm, commit offset.
- **Kiểm chứng zero-downtime thế nào?** Load test liên tục trong lúc rollout: số lỗi phải bằng 0.
- **`server.shutdown=graceful` làm gì?** Ngừng nhận request mới, chờ request đang chạy trong `spring.lifecycle.timeout-per-shutdown-phase` (mặc định 30s), rồi mới đóng pool DB, consumer; là mặc định từ Boot 3.4.
- **Bẫy:** "Chỉ cần readiness probe là đủ zero-downtime." Tắt pod mới là nơi phần lớn lỗi xảy ra.

::::deep[Race giữa SIGTERM và gỡ endpoint]
Đây là phần đa số ứng viên bỏ sót. Xoá pod kích hoạt hai việc độc lập: kubelet chạy preStop rồi gửi SIGTERM, và EndpointSlice controller gỡ pod khỏi Service, sau đó từng kube-proxy và ingress controller mới cập nhật rule. Không có gì đảm bảo việc thứ hai xong trước việc thứ nhất. `preStop sleep` không sửa race mà **cho nó thời gian**: pod vẫn phục vụ bình thường trong vài giây đó, rồi mới bắt đầu tắt.
::::

::::deep[Dừng gọn những thứ ngoài HTTP, và vì sao SIGTERM không tới JVM]
- **Kafka consumer**: ngừng poll, commit offset bản ghi đã xử lý; xử lý idempotent để chịu được chạy lại.
- **`@Scheduled`/`@Async`**: `spring.task.scheduling.shutdown.await-termination=true` (và tương tự cho `spring.task.execution`), kèm thời gian chờ.
- **Job dài**: chia nhỏ, có checkpoint; không thể chờ vô hạn.
- **WebSocket, SSE**: client phải tự reconnect.

JVM nhận SIGTERM thì chạy shutdown hook, Spring đăng ký hook để đóng context; SIGKILL thì không gì chạy. Tín hiệu chỉ tới JVM khi Java là PID 1, hoặc entrypoint script dùng `exec java ...`. Ngân sách ví dụ: 10s preStop + 25s graceful + vài giây đóng tài nguyên phải nhỏ hơn 45s grace period.
::::
