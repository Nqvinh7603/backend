---
title: "Requests và limits trong Kubernetes khác nhau thế nào? Đặt cho JVM và HPA ra sao?"
level: mid
access: pro
order: 440
subtopic: kubernetes
tags: [kubernetes, resources, jvm, hpa]
posts: [kubernetes-cho-backend-dev, docker-cho-spring-boot]
related: [kubernetes-pod-deployment-service, jvm-container-crashloop-oomkilled-debug, jvm-rss-vs-xmx-kubernetes-memory]
quiz:
  question: "Pod JVM có memory limit 2 GiB. Đặt bộ nhớ thế nào cho hợp lý?"
  options:
    - "Memory request = limit, heap khoảng 70–75% limit qua `MaxRAMPercentage`"
    - "`-Xmx2g` để heap dùng vừa đúng bằng memory limit của container"
    - "Bỏ memory limit, để JVM tự lấy thêm RAM của node khi cần"
    - "Heap 100% limit, vì phần ngoài heap không tính vào cgroup"
  answer: 0
  why: "JVM còn metaspace, thread stack, direct buffer ngoài heap, và tất cả đều tính vào memory limit; heap ~75% chừa chỗ cho chúng. `-Xmx2g` với limit 2 GiB gần như chắc chắn bị OOMKilled."
---

## Trả lời ngắn

**Requests** là mức scheduler dùng để xếp pod và là **mức được đảm bảo**; **limits** là **trần cứng**. Vượt CPU limit thì bị **throttle**, vượt memory limit thì bị **OOMKilled**.

```mermaid
flowchart TD
  R["requests"] --> S["Scheduler xếp pod<br/>mức được đảm bảo"]
  L["limits: trần cứng"] --> C["Vượt CPU: throttle, p99 tăng"]
  L --> M["Vượt memory: OOMKilled"]
  R --> H["HPA tính % theo request"]
```

**3 ý phải nói:**

1. JVM: **memory request = limit**, heap **~70–75% limit** qua `MaxRAMPercentage`, chừa chỗ cho phần ngoài heap.
2. CPU request theo mức dùng thật, thường **không đặt CPU limit chặt**: CFS quota chu kỳ 100 ms làm GC, JIT bị **throttle**, p99 tăng.
3. HPA dao động khi deploy vì JVM khởi động tốn CPU: dùng **stabilization window** và metric sát tải (**RPS mỗi pod, consumer lag**).

## 1. Đặt sai thì hậu quả gì?

- **Request quá thấp**: node bị nhồi quá nhiều pod, tranh chấp; thiếu memory thì pod vượt request bị **evict trước**. Request = limit cho cả CPU và memory là QoS **`Guaranteed`**, ít bị evict nhất.
- **Memory limit quá sát heap**: JVM còn bộ nhớ ngoài heap, RSS vượt limit là bị kernel giết **dù heap còn trống**. Cách tính ở câu [Vì sao RSS của JVM lớn hơn -Xmx](/interview/jvm/jvm-rss-vs-xmx-kubernetes-memory/).
- **CPU limit thấp**: CFS quota tính theo **chu kỳ 100 ms**; GC song song và JIT nhiều thread cạn quota sớm, **p99 tăng vọt**. JVM cũng tính số CPU từ limit nên chọn ít thread GC hơn.

## 2. Cấu hình mẫu

```yaml
resources:
  requests: { cpu: "500m", memory: "1Gi" }
  limits:   { memory: "1Gi" }          # không đặt CPU limit chặt
env:
  - name: JAVA_TOOL_OPTIONS
    value: "-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
```

## 3. HPA dao động mỗi lần deploy?

- JVM khởi động **tốn CPU** (JIT, nạp class): pod mới trông như quá tải → HPA thêm pod → pod mới lại tốn CPU.
- Utilization tính theo **% request**; request thấp làm % nhảy mạnh.
- Sửa:
  - Request theo mức **ổn định**.
  - `behavior`: **stabilization window**, giới hạn số pod thêm mỗi phút.
  - Giảm CPU lúc khởi động: AppCDS, CRaC.
  - Scale theo metric sát tải hơn: **request/giây mỗi pod, consumer lag**.

## Câu hỏi nối tiếp

- **Xem throttle ở đâu?** Metric `container_cpu_cfs_throttled_periods_total`.
- **Đặt số dựa vào đâu?** Đo (p95 RSS, CPU dưới tải) cộng dư 20–30%; VPA chế độ recommend giúp gợi ý.
- **Vì sao thêm `ExitOnOutOfMemoryError`?** Heap đầy thật thì JVM thoát ngay, Kubernetes khởi động lại pod sạch thay vì chạy tiếp ở trạng thái hỏng.
- **Bẫy:** "Đặt `-Xmx` bằng memory limit là an toàn." Phần ngoài heap sẽ làm pod bị OOMKilled.
