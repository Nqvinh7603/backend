---
title: "Pod Spring Boot bị restart đúng lúc tải cao, log app không có lỗi gì. Bạn nghi probe thế nào và sửa ra sao?"
level: senior
access: pro
order: 660
subtopic: k8s-ops
tags: [kubernetes, probes, actuator, troubleshooting]
posts: [kubernetes-cho-backend-dev, spring-boot-actuator-va-giam-sat-production]
related: [kubernetes-readiness-liveness-probes, jvm-container-crashloop-oomkilled-debug, kubernetes-hpa-autoscaling-spring-boot, circuit-breaker-bulkhead-cascading-failure]
quiz:
  question: "Giờ cao điểm, `kubectl describe pod` báo `Liveness probe failed: ... context deadline exceeded`, pod restart liên tục, exit code 143. Nguyên nhân hợp lý nhất?"
  options:
    - "Container bị OOMKilled vì vượt memory limit"
    - "Probe xếp hàng chung với request thật trong thread pool đã đầy, chậm quá `timeoutSeconds` mặc định 1 giây"
    - "Image bị pull lại mỗi lần restart"
    - "Startup probe chưa xong nên liveness không chạy"
  answer: 1
  why: "Exit 143 là bị SIGTERM do liveness fail, không phải OOM (137). Context deadline exceeded nghĩa là probe không trả lời kịp: thread Tomcat bận hết, hoặc probe gọi cả DB đang chậm."
  wrong:
    - "OOMKilled cho exit code 137 kèm lý do `OOMKilled`; ở đây là 143, tức SIGTERM từ kubelet."
    - "Pull lại image chỉ làm restart lâu hơn, không làm liveness probe quá hạn."
    - "Startup probe chưa xong thì liveness chưa chạy, mà ở đây chính liveness đang chạy và báo fail."
---

## Trả lời ngắn

Liveness mặc định chỉ chờ 1 giây. Tải cao, probe xếp hàng chung với request thật hoặc kiểm cả DB đang chậm nên quá hạn, pod bị restart oan.

```mermaid
flowchart TD
  T["Tải cao"] --> Q["200 thread Tomcat bận"]
  Q --> P["Liveness chờ > 1 s"]
  P --> R["Fail 3 lần: restart"]
  R --> M["Pod còn lại gánh thêm tải"]
  M --> Q
```

**3 ý phải nói:**

1. Đọc event và exit code trước.
2. Liveness chỉ kiểm bên trong app, timeout rộng.
3. Readiness phải fail trước liveness.

## 1. Đọc event và exit code để xác nhận do probe

Kubelet là bên ra lệnh restart, nên lý do nằm ở Kubernetes chứ log app không ghi.

```bash
kubectl describe pod order-7f9c   # Events: Liveness probe failed ... context deadline exceeded
kubectl get pod order-7f9c -o jsonpath='{.status.containerStatuses[0].lastState}'
```

| Dấu hiệu | Nghĩa |
|---|---|
| exit 143, event liveness failed | bị restart vì probe |
| exit 137, `OOMKilled` | hết memory, không phải probe |
| exit 137, lý do `Error`, event liveness failed | cũng vì probe, app tắt không kịp nên bị kill |

Restart khớp giờ cao điểm hoặc lúc DB chậm thì càng chắc là probe.

## 2. Tách probe sang port riêng và nới timeout

```yaml
livenessProbe:
  httpGet: { path: /actuator/health/liveness, port: 8081 }
  timeoutSeconds: 3
  periodSeconds: 10
  failureThreshold: 6        # ~60 giây mới restart
readinessProbe:
  httpGet: { path: /actuator/health/readiness, port: 8081 }
  timeoutSeconds: 3
  failureThreshold: 3        # rút khỏi Service sớm hơn liveness
```

Đặt `management.server.port=8081` thì Actuator chạy trên server riêng, 200 thread Tomcat có bận hết nó vẫn trả lời được. Đường dẫn phải là `/actuator/health/liveness`, vì `/actuator/health` gộp cả DB và Redis.

Với cấu hình trên, readiness fail khoảng 30 giây là pod rời Service, còn liveness phải fail khoảng 60 giây mới restart. Pod quá tải nhờ vậy được ngừng nhận request mới thay vì bị giết.

## 3. Full GC cũng làm liveness probe quá hạn

Full GC dừng vài giây thì port riêng cũng không trả lời được. Đối chiếu log GC với giờ probe fail. Trùng nhau thì sửa heap hoặc GC, chỉ nới probe thì nguyên nhân vẫn còn đó.

## Câu hỏi nối tiếp

- **Port riêng có nhược điểm gì?** Probe không còn thấy connector chính đã nghẽn. Muốn readiness phản ánh điều đó thì để nó trên port chính.
- **Thiếu pod thật thì sao?** Thêm HPA và chặn bớt bằng rate limit; chỉnh probe không sinh thêm công suất.
- **Bẫy:** Cho liveness kiểm DB thì DB chậm một lúc là mọi pod cùng restart, xem [readiness, liveness, startup](https://steelreed.com/interview/devops/kubernetes-readiness-liveness-probes/).
