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

Readiness fail thì pod rời Service nhưng vẫn chạy. Liveness fail thì container bị restart. Startup probe giữ hai probe kia lại tới khi app khởi động xong.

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

## 1. Startup probe cho app khởi động chậm

Giả sử app khởi động mất 40 giây. Liveness trong cấu hình dưới đây fail 3 lần, cách nhau 10 giây, là restart. Nếu nó chạy ngay từ đầu thì app bị giết ở khoảng giây thứ 30 và không bao giờ lên nổi. Startup probe lo đoạn này: nó cho app tối đa 5 × 30 = 150 giây, và chỉ khi nó thành công thì hai probe kia mới bắt đầu.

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

Spring Boot có sẵn hai endpoint này. Khi app tắt, readiness chuyển sang từ chối traffic trước.

## 2. Chọn readiness hay liveness

App tạm thời chưa phục vụ được, ví dụ đang nạp cache, thì để readiness fail. Pod ngừng nhận request mới, xong việc lại tự vào Service.

Liveness dành cho lúc app kẹt tới mức chỉ restart mới cứu được, như deadlock. Restart làm rớt các request đang chạy dở, nên phân vân giữa hai cái thì chọn readiness.

## 3. Liveness không nên kiểm tra DB

Giả sử liveness kiểm cả DB và DB chậm 30 giây. Mọi pod chung DB đó nên cùng fail, cùng restart, rồi cùng mở lại kết nối làm DB càng quá tải. Trong khi app chẳng hỏng gì. Liveness chỉ nên nhìn trạng thái bên trong app, và `/actuator/health/liveness` mặc định làm đúng như vậy.

## Câu hỏi nối tiếp

- **Bao lâu thì bị restart?** Khoảng `periodSeconds × failureThreshold`, ở trên là 30 giây.
- **Readiness có nên kiểm DB?** Cân nhắc kỹ: DB chung chết thì mọi pod cùng rời Service, cả hệ trả 503.
- **Bẫy:** App khởi động chậm mà tăng `initialDelaySeconds` của liveness thì phải đoán một con số, đoán thiếu là app lại bị giết. Dùng startup probe.
