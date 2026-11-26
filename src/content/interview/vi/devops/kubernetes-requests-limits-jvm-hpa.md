---
title: "Requests và limits trong Kubernetes khác nhau thế nào? Đặt cho JVM và HPA ra sao?"
level: mid
access: pro
order: 140
tags: [kubernetes, resources, jvm, hpa]
posts: [kubernetes-cho-backend-dev, docker-cho-spring-boot]
related: [kubernetes-pod-deployment-service, jvm-container-crashloop-oomkilled-debug]
---

## Trả lời ngắn

Requests là lượng tài nguyên scheduler dùng để xếp pod lên node và là mức được đảm bảo; limits là giới hạn cứng. Vượt CPU limit thì bị throttle (chậm), vượt memory limit thì bị OOMKilled. Với JVM: đặt memory request = limit, heap khoảng 70–75% limit qua `MaxRAMPercentage`, CPU request theo mức dùng thật và thường không đặt CPU limit chặt để tránh throttle.

## Giải thích sâu

### Hậu quả khi đặt sai

- **Request quá thấp:** node bị nhồi quá nhiều pod, tranh chấp, và khi node thiếu memory thì pod vượt request bị evict trước. QoS: request = limit cho cả CPU và memory là `Guaranteed`, ít bị evict nhất.
- **Memory limit quá sát heap:** JVM còn metaspace, thread stack (mỗi thread ~1 MB), code cache, direct buffer, GC; tổng RSS vượt limit là bị kernel giết dù heap còn trống.
- **CPU limit thấp:** CFS quota tính theo chu kỳ 100 ms; GC song song và JIT dùng nhiều thread làm cạn quota sớm, latency p99 tăng vọt. JVM cũng tính số CPU từ limit nên chọn ít thread GC hơn.

```yaml
resources:
  requests: { cpu: "500m", memory: "1Gi" }
  limits:   { memory: "1Gi" }
env:
  - name: JAVA_TOOL_OPTIONS
    value: "-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
```

### HPA dao động mỗi lần deploy

JVM khởi động tốn CPU (JIT, nạp class), nên pod mới trông như quá tải, HPA thêm pod, pod mới lại tốn CPU. Utilization tính theo % request, request thấp làm % nhảy mạnh. Sửa: đặt request theo mức ổn định, cấu hình `behavior` (stabilization window, giới hạn số pod thêm mỗi phút), giảm CPU lúc khởi động (AppCDS, CRaC), hoặc scale theo metric sát tải hơn như request/giây mỗi pod, consumer lag.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý ghi điểm: đặt số dựa trên đo đạc (p95 RSS, CPU dưới tải) cộng dư 20–30%, không đoán; VPA ở chế độ recommend giúp gợi ý.
- Hỏi tiếp: "Xem throttle ở đâu?" — metric `container_cpu_cfs_throttled_periods_total`.
- `-Xmx` cố định cũng được nhưng phải đổi cùng limit; phần trăm tự thích nghi.
- **Hiểu lầm thường gặp:** đặt `-Xmx` bằng memory limit là an toàn; phần ngoài heap sẽ làm pod bị OOMKilled.
