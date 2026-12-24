---
status: hidden
title: "Requests và limits trong Kubernetes khác nhau thế nào? Đặt cho JVM và HPA ra sao?"
level: mid
access: pro
order: 570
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
  wrong:
    - "Ngoài heap còn metaspace, thread stack, direct buffer. Cộng lại vượt 2 GiB là pod bị OOMKilled."
    - "Không có limit thì một pod rò bộ nhớ có thể ăn hết RAM của node và kéo pod khác chết theo."
    - "Cgroup đếm mọi bộ nhớ của process, cả phần ngoài heap. Heap 100% là không còn chỗ cho phần đó."
---

## Trả lời ngắn

**Requests** là mức Kubernetes dùng để xếp pod lên node và là **mức được đảm bảo**; **limits** là **trần cứng**. Vượt CPU limit thì bị **bóp chậm** (throttle), vượt memory limit thì bị **giết** (OOMKilled).

```mermaid
flowchart TD
  R["requests"] --> S["Scheduler xếp pod<br/>mức được đảm bảo"]
  L["limits: trần cứng"] --> C["Vượt CPU: throttle, p99 tăng"]
  L --> M["Vượt memory: OOMKilled"]
  R --> H["HPA tính % theo request"]
```



**3 ý phải nói:**

1. Memory request = limit, heap ~75%.
2. Không đặt CPU limit chặt.
3. HPA cần chống dao động.

## 1. Đặt bộ nhớ cho JVM thế nào?

Giống thuê kho: request là diện tích được giữ chỗ chắc chắn, limit là vạch tường không được vượt; hàng (heap) không được chất kín vì còn lối đi và kệ (bộ nhớ ngoài heap).

```yaml
resources:
  requests: { cpu: "500m", memory: "1Gi" }
  limits:   { memory: "1Gi" }          # không đặt CPU limit chặt
env:
  - name: JAVA_TOOL_OPTIONS
    value: "-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
```

JVM còn metaspace, thread stack, buffer ngoài heap, và tất cả đều tính vào limit. `-Xmx2g` với limit 2 GiB gần như chắc chắn bị OOMKilled.

## 2. Vì sao không đặt CPU limit chặt?

CPU limit bị áp theo từng khoảng 100 ms. GC hay JIT dùng nhiều CPU một lúc là bị bóp, độ trễ p99 tăng vọt dù CPU trung bình thấp.

## 3. HPA dao động mỗi lần deploy?

JVM khởi động **tốn CPU**, pod mới trông như quá tải, HPA thêm pod, pod mới lại tốn CPU. Sửa: đặt request theo mức ổn định, thêm **stabilization window**, hoặc co giãn theo **request/giây mỗi pod** hay độ trễ hàng đợi.

## Câu hỏi nối tiếp

- **Pod bị OOMKilled mà log không lỗi?** Kernel giết từ ngoài khi tổng bộ nhớ vượt limit.
- **HPA tính % theo gì?** Theo % của request; request quá thấp làm % nhảy mạnh.
- **Bẫy:** "Đặt `-Xmx` bằng memory limit." Phải chừa chỗ cho phần ngoài heap.
