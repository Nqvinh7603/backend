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

Liveness mặc định chỉ chờ **1 giây**. Lúc tải cao, probe **xếp hàng chung thread pool** hoặc **kiểm cả DB**, nên quá hạn: pod restart, các pod khác **sập dây chuyền**.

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
2. Liveness chỉ kiểm bên trong app, có timeout rộng.
3. Readiness phải fail trước liveness.

## 1. Xác nhận là do probe

Giống bác sĩ đo mạch đúng lúc bệnh nhân đang chạy bộ: mạch nhanh không có nghĩa là bệnh.

```bash
kubectl describe pod order-7f9c   # Events: Liveness probe failed ... context deadline exceeded
kubectl get pod order-7f9c -o jsonpath='{.status.containerStatuses[0].lastState}'
```

| Dấu hiệu | Nghĩa |
|---|---|
| exit 143, event liveness failed | bị restart vì probe |
| exit 137, `OOMKilled` | hết memory, không phải probe |
| restart khớp giờ cao điểm hoặc lúc DB chậm | probe phụ thuộc tải hoặc DB |

## 2. Sửa thế nào?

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

- Dùng **`/actuator/health/liveness`**, đừng dùng `/actuator/health`: endpoint tổng gồm cả DB, Redis.
- **`management.server.port=8081`**: Actuator chạy trên server riêng, không tranh thread với request thật.
- Liveness **chậm tay hơn** readiness: quá tải thì rút pod khỏi Service, không giết nó.

## 3. Còn GC thì sao?

Full GC dừng JVM vài giây cũng làm probe hụt. Xem log GC: nếu pause dài trùng lúc fail thì sửa heap hoặc GC, đừng chỉ nới probe.

## Câu hỏi nối tiếp

- **Port riêng có nhược điểm gì?** Probe không còn đo được connector chính đã nghẽn; readiness muốn phản ánh điều đó thì để trên port chính.
- **Thiếu pod thật thì sao?** Thêm HPA và giới hạn tải bằng rate limit; probe không thay được capacity.
- **Bẫy:** "Liveness kiểm DB cho chắc." DB chậm 30 giây là mọi pod cùng restart; xem [readiness, liveness, startup](https://steelreed.com/interview/devops/kubernetes-readiness-liveness-probes/).
