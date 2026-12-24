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

Phải đúng ở **cả hai đầu**: **lúc lên**, pod chỉ nhận traffic khi readiness thật sự sẵn sàng; **lúc xuống**, chạy **`preStop` sleep** để Service kịp gỡ pod, rồi JVM mới nhận SIGTERM và **tắt êm**.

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

## 1. Vì sao cần `preStop`?

Giống quán đóng cửa: treo biển "đã đóng" trước vài phút để khách mới không vào, rồi mới phục vụ nốt khách đang ngồi.

- Khi xoá pod, Kubernetes gửi SIGTERM và gỡ pod khỏi Service **cùng lúc**.
- Load balancer cập nhật **chậm vài giây**: request vẫn tới pod đã đóng cổng, ra **502**.

```yaml
spec:
  terminationGracePeriodSeconds: 45
  containers:
    - name: app
      lifecycle:
        preStop:
          sleep: { seconds: 10 }
```

```properties
server.shutdown=graceful
spring.lifecycle.timeout-per-shutdown-phase=25s
```

10 giây chờ + 25 giây tắt êm phải **nhỏ hơn 45 giây**, nếu không pod bị SIGKILL (exit 137).

## 2. Còn kiểm gì khi deploy vẫn lỗi?

- `ENTRYPOINT` dạng mảng để SIGTERM tới được JVM.
- `preStop.sleep` cần Kubernetes 1.30+; cluster cũ dùng `exec` gọi `sleep 10`, và image (distroless) phải có lệnh `sleep`.
- Rollout `maxUnavailable: 0`, `maxSurge: 1` để luôn đủ pod.
- Thời gian giữ kết nối rảnh của proxy phải **ngắn hơn** của app.

## 3. PodDisruptionBudget dùng khi nào?

PDB giới hạn số pod bị tắt cùng lúc khi **dọn node** hay nâng cấp cluster; nó **không áp dụng** cho rollout.

## Câu hỏi nối tiếp

- **Kafka consumer khi tắt?** Ngừng nhận việc mới, xử lý xong việc đang làm, commit offset.
- **Kiểm chứng không downtime thế nào?** Chạy tải liên tục trong lúc rollout: số lỗi phải bằng 0.
- **Bẫy:** "Chỉ cần readiness probe là đủ." Phần lớn lỗi xảy ra lúc pod tắt.
