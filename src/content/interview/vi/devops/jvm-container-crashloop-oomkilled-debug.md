---
status: hidden
title: "Pod Spring Boot bị CrashLoopBackOff hoặc restart với exit code 137. Bạn điều tra thế nào?"
level: senior
access: pro
order: 650
subtopic: k8s-ops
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
  wrong:
    - "`OutOfMemoryError` chỉ có khi heap đầy. Bị kernel giết bằng SIGKILL thì JVM chết ngay, không kịp in gì."
    - "Liveness fail thì lý do không ghi OOMKilled; kubelet gửi SIGTERM trước, app tắt gọn sẽ ra exit 143."
    - "Heap đầy thì JVM ném `OutOfMemoryError` và có log. Exit 137 là bị SIGKILL từ ngoài, không phải tự thoát."
---

## Trả lời ngắn

**CrashLoopBackOff** chỉ nói container cứ chết và Kubernetes **chờ lâu dần** trước khi khởi động lại; nguyên nhân nằm ở **exit code và log lần chạy trước**. Bắt đầu bằng `kubectl describe pod` và `kubectl logs --previous`.

```mermaid
flowchart TD
  A["kubectl describe pod<br/>Last State, Exit Code"] --> B{"Exit code?"}
  B -->|"1 + stack trace"| C["Lỗi config, Secret, DB"]
  B -->|"137 + OOMKilled"| D["RSS vượt memory limit"]
  B -->|"143 + probe failed"| E["Liveness quá gắt"]
  A --> L["kubectl logs --previous"]
```


**3 ý phải nói:**

1. CrashLoopBackOff là triệu chứng.
2. 137 là SIGKILL, 143 là SIGTERM.
3. OOMKilled khác `OutOfMemoryError`.

## 1. Bắt đầu bằng lệnh gì?

Giống xe chết máy liên tục: đừng chỉ nổ máy lại, mà xem đèn báo (exit code) và hộp đen lần chạy trước (log `--previous`).

```bash
kubectl describe pod order-7d9f   # Last State: OOMKilled, Exit Code: 137
kubectl logs order-7d9f --previous
kubectl get events --sort-by=.lastTimestamp
```

## 2. Đọc dấu hiệu thế nào?

| Dấu hiệu | Nguyên nhân hay gặp |
|---|---|
| Exit 1, log có lỗi | thiếu cấu hình, Secret, không kết nối được DB |
| Exit 137, `OOMKilled` | bộ nhớ tiến trình vượt limit |
| Exit 143, event `Liveness probe failed` | probe quá gắt, khởi động chậm |
| Log trống | sai `ENTRYPOINT`, sai kiến trúc image |

## 3. OOMKilled mà log không có lỗi?

- **Kernel giết từ ngoài** khi tổng bộ nhớ (heap + ngoài heap) vượt limit, nên JVM không kịp ném `OutOfMemoryError`.
- Đặt heap khoảng **75% limit**, đo phần ngoài heap bằng Native Memory Tracking. Cách tính ở câu [Vì sao RSS của JVM lớn hơn -Xmx](https://steelreed.com/interview/jvm/jvm-rss-vs-xmx-kubernetes-memory/).

## Câu hỏi nối tiếp

- **Khởi động chậm bị liveness giết liên tục?** Dùng **startup probe**.
- **Image không có shell thì debug sao?** `kubectl debug -it pod --image=busybox --target=app`.
- **Bẫy:** "Tăng memory limit là xong." Nếu rò rỉ bộ nhớ thì chỉ kéo dài thời gian tới lần chết sau.
