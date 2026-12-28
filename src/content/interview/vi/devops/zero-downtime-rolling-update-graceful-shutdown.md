---
title: "Làm sao deploy Spring Boot trên Kubernetes không rơi request nào? Mỗi lần deploy thấy lỗi 502 thì điều tra gì?"
level: senior
access: max
order: 1010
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
  wrong:
    - "Pod nhận traffic sớm hay muộn là do readiness, không phải liveness; và 502 ở đây thường đến từ pod cũ đang tắt."
    - "PDB chỉ áp dụng khi pod bị đuổi chủ động như drain node; rolling update của Deployment không hỏi PDB."
    - "Tắt pod cũ nhanh hơn chỉ làm nhiều pod đang tắt còn nằm trong endpoint hơn, tức thêm 502 và bớt sức phục vụ."
---

## Trả lời ngắn

Pod mới chỉ nhận traffic khi readiness đạt. Pod cũ chờ vài giây bằng `preStop` cho Service gỡ nó ra, rồi JVM mới nhận SIGTERM và làm nốt request dở.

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

1. Readiness phản ánh sẵn sàng thật.
2. `preStop` sleep trước khi tắt.
3. Tổng thời gian dưới grace period.

## 1. Vì sao tắt pod gây lỗi 502

Kubernetes báo gỡ pod khỏi Service, cùng lúc đó bắt đầu tắt pod. Tắt thì nhanh, còn load balancer phải vài giây sau mới biết. Trong mấy giây ấy request vẫn được gửi tới một cổng đã đóng, và người dùng nhận 502.

Spring Boot tắt êm (mặc định từ 3.4) chỉ lo cho request đã vào tới app. Muốn che khoảng trễ kia thì cho pod ngủ 10 giây trước khi nhận SIGTERM:

```yaml
spec:
  terminationGracePeriodSeconds: 45
  containers:
    - name: app
      lifecycle:
        preStop:
          sleep: { seconds: 10 }
```

## 2. Đặt `terminationGracePeriodSeconds` đủ dài

`preStop` cũng tính vào `terminationGracePeriodSeconds`. Ngủ 10 giây, tắt êm tối đa 25 giây, còn dư 10 giây. Vượt 45 giây thì pod bị SIGKILL (exit 137), request dở mất theo.

```properties
server.shutdown=graceful
spring.lifecycle.timeout-per-shutdown-phase=25s
```

## 3. Đã có `preStop` mà vẫn lỗi 502

Soát lần lượt:

- `ENTRYPOINT` viết dạng mảng chưa? Dạng chuỗi thì shell nhận SIGTERM thay cho JVM.
- Cluster dưới 1.30 chưa bật sẵn `preStop.sleep`, phải dùng `exec` gọi `sleep 10`. Image distroless không có lệnh `sleep`.
- Rollout đặt `maxUnavailable: 0`, `maxSurge: 1` để luôn đủ pod.
- Proxy phải bỏ kết nối rảnh sớm hơn app, nếu không nó gửi request vào kết nối app vừa đóng.

## Câu hỏi nối tiếp

- **PodDisruptionBudget có giúp không?** Không. Nó giới hạn số pod bị đuổi khi drain node hay nâng cluster, rollout không hỏi tới nó.
- **Kafka consumer khi tắt?** Ngừng nhận việc mới, xử lý xong việc đang làm, commit offset.
- **Kiểm chứng thế nào?** Bắn tải liên tục trong lúc rollout, số lỗi phải bằng 0.
- **Bẫy:** Chỉ cấu hình readiness thì mới lo được lúc pod khởi động. Phần lớn 502 lúc deploy đến từ pod đang tắt.
