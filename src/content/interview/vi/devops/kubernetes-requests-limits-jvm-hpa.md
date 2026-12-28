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

Requests là phần được giữ cho pod, Kubernetes dựa vào đó để chọn node. Limits là trần: vượt CPU thì bị bóp chậm, vượt memory thì bị giết (OOMKilled).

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

## 1. Đặt memory limit và heap cho JVM

```yaml
resources:
  requests: { cpu: "500m", memory: "1Gi" }
  limits:   { memory: "1Gi" }          # không đặt CPU limit chặt
env:
  - name: JAVA_TOOL_OPTIONS
    value: "-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
```

75% của 1 GiB là 768 MiB cho heap, còn 256 MiB cho metaspace, thread stack và direct buffer. Kernel tính tất cả vào limit. Vì thế `-Xmx2g` với limit 2 GiB gần như chắc chắn bị OOMKilled.

Memory request đặt bằng limit để node luôn đủ chỗ. Request thấp hơn thì xếp được nhiều pod hơn, nhưng node có thể hết RAM khi các pod cùng dùng nhiều.

## 2. CPU limit gây throttle, tăng p99

CPU limit tính theo từng khoảng 100 ms. Limit 2 CPU nghĩa là mỗi khoảng được dùng 200 ms CPU. Tám thread cùng bận vì request, GC và JIT thì tiêu hết trong 25 ms, rồi cả app đứng chờ 75 ms. Bỏ CPU limit hoặc đặt rộng, nhưng vẫn khai request.

## 3. Tránh HPA thêm pod thừa khi deploy

HPA tính phần trăm theo request. Pod mới còn đang JIT, dùng 1 CPU trên request `500m` là 200%, nên HPA tưởng quá tải và thêm pod, pod thêm vào cũng tốn CPU như vậy.

Trước hết đặt request sát mức dùng lúc ổn định, rồi thêm stabilization window để HPA chờ. Vẫn dao động thì co giãn theo số request/giây mỗi pod, hoặc theo độ trễ hàng đợi với worker.

## Câu hỏi nối tiếp

- **Sao bị OOMKilled mà log không có lỗi?** Kernel giết process từ bên ngoài, JVM không kịp ghi gì.
- **Request CPU quá thấp thì HPA ra sao?** Mẫu số nhỏ nên phần trăm nhảy mạnh, số pod lên xuống liên tục.
- **Bẫy:** Đặt `-Xmx` bằng memory limit thì chạy êm lúc đầu, tới khi heap đầy mới bị giết, thường đúng giờ cao điểm.
