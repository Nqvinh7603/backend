---
title: "Requests và limits trong Kubernetes khác nhau thế nào? Đặt cho JVM và HPA ra sao?"
level: mid
access: pro
order: 440
subtopic: kubernetes
tags: [kubernetes, resources, jvm, hpa]
posts: [kubernetes-cho-backend-dev, docker-cho-spring-boot]
related: [kubernetes-pod-deployment-service, jvm-container-crashloop-oomkilled-debug]
---

## Trả lời ngắn

**Requests** là lượng tài nguyên scheduler dùng để xếp pod và là **mức được đảm bảo**; **limits** là **giới hạn cứng**. Vượt CPU limit thì bị **throttle** (chậm), vượt memory limit thì bị **OOMKilled**. Với JVM: **memory request = limit**, heap **~70–75% limit** qua `MaxRAMPercentage`, CPU request theo mức dùng thật và thường **không đặt CPU limit chặt**.

## 1. Đặt sai thì hậu quả gì?

- **Request quá thấp**: node bị nhồi quá nhiều pod, tranh chấp; thiếu memory thì pod vượt request bị **evict trước**. Request = limit cho cả CPU và memory là QoS **`Guaranteed`**, ít bị evict nhất.
- **Memory limit quá sát heap**: JVM còn metaspace, thread stack (~1 MB mỗi thread), code cache, direct buffer, GC; RSS vượt limit là bị kernel giết **dù heap còn trống**.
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

## Tóm tắt

- Request để xếp lịch và đảm bảo; limit là trần cứng.
- Memory request = limit, heap ~75%.
- Tránh CPU limit chặt vì throttle làm tăng p99.
- HPA: stabilization window, metric theo tải thật.

## Câu hỏi nối tiếp

- **Xem throttle ở đâu?** Metric `container_cpu_cfs_throttled_periods_total`.
- **Đặt số dựa vào đâu?** Đo (p95 RSS, CPU dưới tải) cộng dư 20–30%; VPA chế độ recommend giúp gợi ý.
- **Bẫy:** "Đặt `-Xmx` bằng memory limit là an toàn." Phần ngoài heap sẽ làm pod bị OOMKilled.

::::deep[`-Xmx` cố định hay phần trăm]
`-Xmx` cố định vẫn dùng được, nhưng mỗi lần đổi memory limit phải nhớ đổi theo; quên là heap quá to (OOMKilled) hoặc quá nhỏ (lãng phí). `MaxRAMPercentage` tự thích nghi theo limit của container. Kết hợp `ExitOnOutOfMemoryError` để khi heap thật sự đầy, JVM thoát ngay và Kubernetes khởi động lại pod sạch, thay vì chạy tiếp ở trạng thái hỏng.
::::
