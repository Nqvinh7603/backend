---
title: "Pod Spring Boot bị CrashLoopBackOff hoặc restart với exit code 137. Bạn điều tra thế nào?"
level: senior
access: pro
order: 450
subtopic: kubernetes
tags: [kubernetes, debugging, jvm, oom]
posts: [kubernetes-cho-backend-dev, docker-cho-spring-boot]
related: [kubernetes-requests-limits-jvm-hpa, kubernetes-readiness-liveness-probes, dockerfile-spring-boot-best-practices, jvm-rss-vs-xmx-kubernetes-memory]
quiz:
  question: "Pod Spring Boot restart; `kubectl describe pod` báo Last State: OOMKilled, exit 137, nhưng log không có `OutOfMemoryError`. Giải thích nào đúng?"
  options:
    - "Log bị mất; JVM luôn in `OutOfMemoryError` trước khi bị OOMKilled"
    - "Liveness probe fail nên kubelet giết container với exit 137"
    - "Cgroup giết process vì RSS vượt memory limit, JVM không kịp báo"
    - "Heap Java đầy nên JVM tự thoát với exit code 137"
  answer: 2
  why: "OOMKilled là kernel/cgroup giết từ ngoài khi RSS (heap và phần ngoài heap) vượt limit, nên JVM không ném `OutOfMemoryError`. Liveness fail gửi SIGTERM trước, tắt gọn thì ra 143, và không có nhãn OOMKilled."
---

## Trả lời ngắn

**CrashLoopBackOff** chỉ nói container cứ chết và kubelet **chờ lâu dần** trước khi restart; nguyên nhân nằm ở **exit code và log lần chạy trước**. Bắt đầu bằng `kubectl describe pod` và `kubectl logs --previous`.

```mermaid
flowchart TD
  A["kubectl describe pod<br/>Last State, Exit Code"] --> B{"Exit code?"}
  B -->|"1 + stack trace"| C["Lỗi config, Secret, DB"]
  B -->|"137 + OOMKilled"| D["RSS vượt memory limit"]
  B -->|"143 + probe failed"| E["Liveness quá gắt"]
  A --> L["kubectl logs --previous"]
```

**3 ý phải nói:**

1. CrashLoopBackOff là **triệu chứng**; đọc **exit code**, **events** và log **`--previous`**.
2. **137 = SIGKILL**: OOMKilled hoặc quá grace period; liveness fail gửi **SIGTERM trước**, tắt gọn thì là **143**.
3. **OOMKilled** là kernel/cgroup giết từ ngoài, khác `OutOfMemoryError` của JVM; heap **~75% limit**, đo ngoài heap bằng **NMT**.

## 1. Bắt đầu điều tra bằng lệnh gì?

```bash
kubectl describe pod order-7d9f   # Last State: Terminated, Reason: OOMKilled, Exit Code: 137
kubectl logs order-7d9f --previous
kubectl get events --sort-by=.lastTimestamp
```

## 2. Đọc dấu hiệu thế nào?

| Dấu hiệu | Nguyên nhân hay gặp |
|---|---|
| Exit 1, log có stack trace | Lỗi cấu hình, thiếu biến môi trường/Secret, không kết nối được DB |
| Exit 137, `OOMKilled` | RSS vượt limit (heap + ngoài heap) |
| Exit 143 (hoặc 137 nếu không tắt kịp trong grace period), event `Liveness probe failed` | Probe quá gắt, khởi động chậm, GC pause dài |
| Exit 143, không có event probe | Nhận SIGTERM (deploy, scale down, evict), tắt bình thường |
| Log trống | Sai `ENTRYPOINT`, sai kiến trúc image (arm64/amd64), thiếu quyền |

## 3. OOMKilled mà log không có lỗi?

- **Kernel giết từ ngoài** nên JVM không kịp ghi gì; khác `java.lang.OutOfMemoryError` (heap đầy, có log).
- So heap tối đa với limit (**~75% limit**) và đo phần **ngoài heap** bằng Native Memory Tracking (NMT). Cách tính ở câu [Vì sao RSS của JVM lớn hơn -Xmx](/interview/jvm/jvm-rss-vs-xmx-kubernetes-memory/).
- Memory **tăng dần theo thời gian** thì nghi leak: heap dump (`-XX:+HeapDumpOnOutOfMemoryError` ra volume), hoặc `ExitOnOutOfMemoryError` để chết sạch thay vì chạy dở dang.

## 4. Debug container không có shell?

Image distroless không có shell: `kubectl debug -it pod --image=busybox --target=app` gắn **ephemeral container** chung namespace process.

## Câu hỏi nối tiếp

- **Khởi động chậm bị liveness giết liên tục?** Dùng **startup probe**.
- **Alert gì?** Số lần restart, và `container_memory_working_set_bytes` so với limit.
- **Bẫy:** "Tăng memory limit là xong." Nếu là leak thì chỉ kéo dài thời gian trước lần chết tiếp theo.
