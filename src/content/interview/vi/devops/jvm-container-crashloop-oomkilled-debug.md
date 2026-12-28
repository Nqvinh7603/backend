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

CrashLoopBackOff chỉ nói container cứ chết và Kubernetes chờ lâu dần trước khi chạy lại. Nguyên nhân nằm ở exit code trong `kubectl describe pod` và log của lần chạy trước.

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

## 1. Đọc log lần chạy trước bằng `--previous`

`kubectl logs order-7d9f` lúc này chỉ in banner Spring Boot của lần khởi động mới. Lỗi nằm trong container đã chết, muốn đọc phải thêm `--previous`:

```bash
kubectl describe pod order-7d9f   # Last State: OOMKilled, Exit Code: 137
kubectl logs order-7d9f --previous
kubectl get events --sort-by=.lastTimestamp
```

`describe` cho biết container chết kiểu gì, `events` cho biết kubelet có giết nó không.

## 2. Tra nguyên nhân theo exit code

| Dấu hiệu | Nguyên nhân hay gặp |
|---|---|
| Exit 1, log có lỗi | thiếu cấu hình, Secret, không kết nối được DB |
| Exit 137, `OOMKilled` | bộ nhớ tiến trình vượt limit |
| Exit 143, event `Liveness probe failed` | probe quá gắt, khởi động chậm |
| Log trống, không chạy được lệnh | sai `ENTRYPOINT` |
| Log chỉ có `exec format error` | sai kiến trúc image |

Liveness fail mà app tắt không kịp hạn thì cũng ra 137, nhưng lý do không ghi `OOMKilled`.

## 3. Vì sao pod bị OOMKilled khi heap chưa đầy

Metaspace, thread stack và direct buffer nằm ngoài heap. Với limit 1 GiB, heap dùng 800 MiB và phần đó tốn 250 MiB thì tổng là 1.050 MiB, vượt 1.024. Kernel gửi SIGKILL, JVM chết ngay nên không kịp ném `OutOfMemoryError`.

Đặt heap khoảng 75% limit và đo phần ngoài heap bằng Native Memory Tracking. Cách tính ở câu [Vì sao RSS của JVM lớn hơn -Xmx](https://steelreed.com/interview/jvm/jvm-rss-vs-xmx-kubernetes-memory/).

## Câu hỏi nối tiếp

- **Khởi động chậm bị liveness giết liên tục?** Dùng startup probe; nó chưa qua thì liveness chưa chạy.
- **Image không có shell thì debug sao?** `kubectl debug -it order-7d9f --image=busybox --target=app`.
- **Bẫy:** Tăng memory limit khi app đang rò rỉ bộ nhớ thì chỉ lùi lần chết sau. Xem RSS có tăng mãi không rồi hãy tăng.
