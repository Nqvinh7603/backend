---
title: "Readiness, liveness và startup probe khác nhau thế nào? Cấu hình cho Spring Boot ra sao?"
level: mid
access: pro
order: 420
subtopic: kubernetes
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
---

## Trả lời ngắn

**Readiness** fail thì pod bị **gỡ khỏi endpoint** của Service nhưng vẫn chạy; **liveness** fail thì kubelet **restart container**. **Startup probe** chặn hai probe kia tới khi app khởi động xong, để JVM chậm không bị liveness giết.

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

1. **Readiness**: có nên nhận traffic không; **liveness**: có kẹt tới mức cần restart không; **startup** cho JVM khởi động chậm.
2. **Liveness không kiểm dependency ngoài** (DB): DB chậm là mọi pod restart cùng lúc, sập dây chuyền.
3. Spring Boot có sẵn **`/actuator/health/readiness`** và **`/liveness`**; khi tắt, readiness chuyển **`REFUSING_TRAFFIC`** trước.

## 1. Mỗi probe trả lời câu hỏi gì?

| Probe | Câu hỏi | Fail thì |
|---|---|---|
| Readiness | "Có nên gửi request cho tôi không?" (đang khởi động, warm-up, đang tắt, tạm quá tải) | Gỡ khỏi endpoint |
| Liveness | "Tôi có bị kẹt không tự hồi phục được không?" (deadlock, event loop chết) | Restart container |
| Startup | "Tôi khởi động xong chưa?" | Chưa xong thì chưa chạy hai probe kia |

Liveness **chỉ kiểm trạng thái nội bộ**.

## 2. Cấu hình mẫu

```yaml
startupProbe:
  httpGet: { path: /actuator/health/liveness, port: 8080 }
  periodSeconds: 5
  failureThreshold: 30        # chờ tối đa 150 giây
readinessProbe:
  httpGet: { path: /actuator/health/readiness, port: 8080 }
  periodSeconds: 5
livenessProbe:
  httpGet: { path: /actuator/health/liveness, port: 8080 }
  periodSeconds: 10
  failureThreshold: 3
```

## 3. Lỗi kinh điển là gì?

- **Đưa kiểm tra DB vào liveness**: DB chậm một lúc là **toàn bộ pod restart cùng lúc**, sự cố nhỏ thành sập dây chuyền và thêm tải khi JVM khởi động lại.
- Phụ thuộc bên ngoài, nếu có, chỉ nên ảnh hưởng **readiness**; và cả readiness cũng cần cân nhắc, vì DB chết thì **mọi pod cùng not-ready**.

## 4. Spring Boot hỗ trợ gì?

- Tự bật nhóm probe khi phát hiện chạy trên Kubernetes.
- Khi tắt, readiness chuyển **`REFUSING_TRAFFIC`** trước để pod rời endpoint.

## Câu hỏi nối tiếp

- **GC pause dài có làm pod bị restart không?** Có, nếu timeout và `failureThreshold` liveness quá gắt.
- **Probe nên chạy ở port nào?** **Management port riêng**, để không bị thread pool của API đang quá tải chặn.
- **Tự chuyển trạng thái readiness được không?** Được: `AvailabilityChangeEvent.publish(ctx, ReadinessState.REFUSING_TRAFFIC)`, ví dụ khi consumer lag quá lớn.
- **Bẫy:** "Readiness và liveness dùng chung một endpoint kiểm tra mọi thứ." Hai probe có mục đích và hậu quả khác nhau.

::::deep[Tính thời gian chịu đựng của probe]
Thời gian từ lúc kẹt tới lúc restart ≈ `periodSeconds × failureThreshold` (cộng `timeoutSeconds`). Với cấu hình trên: liveness 10 s × 3 = ~30 giây. Nếu GC full có thể dừng 5–10 giây, timeout 1 giây mặc định sẽ fail liên tiếp; đặt `timeoutSeconds` vài giây và đủ `failureThreshold`, rồi sửa gốc là GC pause chứ không chỉ nới probe.
::::

::::deep[Vì sao DB chậm làm cả cụm restart liên tục, và cấu hình health group]
1. Health indicator `db` chạy lâu hơn `timeoutSeconds` của probe nên probe timeout.
2. Liveness có `db`, sau `failureThreshold` lần kubelet kill pod.
3. Pod mới khởi động, mở lại pool kết nối, DB càng quá tải; vòng lặp lặp lại.

```yaml
management.endpoint.health.group:
  liveness.include: livenessState            # không có db
  readiness.include: readinessState,db       # cân nhắc kỹ trước khi thêm dependency
```

Readiness có `db` thì DB chung chết làm mọi pod not-ready và ingress trả 503; đôi khi tốt hơn là để app tự trả lỗi có kiểm soát qua circuit breaker. Dependency bên ngoài như cổng thanh toán: không gọi API thật mỗi lần probe, dùng tỉ lệ lỗi gần đây hoặc kết quả cache, chỉ để quan sát và cảnh báo. App khởi động chậm thì dùng `startupProbe`, đừng nới `initialDelaySeconds` của liveness.
::::
