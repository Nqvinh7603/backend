---
status: hidden
title: "Readiness, liveness và startup probe khác nhau thế nào? Cấu hình cho Spring Boot ra sao?"
level: mid
access: pro
order: 540
subtopic: kubernetes
tier: core
tags: [kubernetes, probes, actuator]
posts: [chien-luoc-deploy-rolling-blue-green-canary, kubernetes-cho-backend-dev, spring-boot-actuator-va-giam-sat-production]
related: [kubernetes-pod-deployment-service, zero-downtime-rolling-update-graceful-shutdown, jvm-container-crashloop-oomkilled-debug, spring-boot-actuator-endpoints-security]
quiz:
  question: "Liveness probe của app Spring Boot kiểm cả kết nối DB. DB chậm 30 giây. Chuyện gì xảy ra?"
  options:
    - "Pod bị gỡ khỏi Service nhưng vẫn chạy, chờ DB hồi phục"
    - "Không gì cả, vì liveness chỉ chạy lúc pod khởi động"
    - "Startup probe tự tạm dừng liveness cho tới khi DB ổn"
    - "Mọi pod bị restart cùng lúc dù không hỏng, sập dây chuyền"
  answer: 3
  why: "Liveness fail thì kubelet restart container, nên kiểm dependency ngoài làm mọi pod restart cùng lúc khi DB chậm. Bị gỡ khỏi endpoint mà vẫn chạy là hành vi của readiness."
  wrong:
    - "Gỡ khỏi Service mà vẫn chạy là hành vi của readiness. Liveness fail thì container bị restart."
    - "Liveness chạy định kỳ suốt đời container, không chỉ lúc khởi động."
    - "Startup probe chỉ chạy lúc khởi động; thành công một lần là xong, không dừng liveness về sau."
---

## Trả lời ngắn

**Readiness** fail thì pod bị **gỡ khỏi Service** nhưng vẫn chạy; **liveness** fail thì Kubernetes **khởi động lại container**. **Startup probe** chặn hai probe kia tới khi app khởi động xong, để JVM chậm không bị giết oan.

```mermaid
flowchart TD
  S["Startup probe"] -->|"chưa xong: chờ"| S
  S -->|"xong"| P["Bật readiness + liveness"]
  P --> R{"Readiness fail?"}
  R -->|"có"| E["Gỡ khỏi endpoint, vẫn chạy"]
  P --> L{"Liveness fail?"}
  L -->|"có"| K["Restart container"]
```



**3 ý phải nói:**

1. Readiness: có nhận traffic không.
2. Liveness: có kẹt cần restart không.
3. Liveness không kiểm DB.

## 1. Mỗi probe trả lời câu hỏi gì?

Giống nhân viên quầy: readiness là "đang rảnh nhận khách không" (bận thì tạm úp biển); liveness là "còn tỉnh không" (ngất thì gọi người thay).

| Probe | Câu hỏi | Fail thì |
|---|---|---|
| Readiness | có nên gửi request cho tôi không? | gỡ khỏi Service |
| Liveness | tôi có bị kẹt không tự hồi phục được? | restart container |
| Startup | tôi khởi động xong chưa? | chưa chạy hai probe kia |

## 2. Cấu hình mẫu

```yaml
startupProbe:
  httpGet: { path: /actuator/health/liveness, port: 8080 }
  periodSeconds: 5
  failureThreshold: 30        # chờ tối đa 150 giây
readinessProbe:
  httpGet: { path: /actuator/health/readiness, port: 8080 }
livenessProbe:
  httpGet: { path: /actuator/health/liveness, port: 8080 }
  periodSeconds: 10
  failureThreshold: 3
```

Spring Boot có sẵn hai endpoint này; khi tắt, readiness chuyển sang từ chối traffic trước.

## 3. Lỗi kinh điển là gì?

Liveness kiểm cả DB. DB chậm 30 giây thì **mọi pod cùng bị restart**, pod mới mở lại kết nối làm DB càng quá tải: sập dây chuyền. Liveness chỉ kiểm **trạng thái bên trong** app.

## Câu hỏi nối tiếp

- **Bao lâu thì bị restart?** Khoảng `periodSeconds × failureThreshold`, ở trên là ~30 giây.
- **Readiness có nên kiểm DB?** Cân nhắc: DB chung chết thì mọi pod cùng không ready, cả hệ trả 503.
- **Bẫy:** "Khởi động chậm thì tăng `initialDelaySeconds` của liveness." Dùng startup probe thay vì nới liveness.
