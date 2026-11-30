---
title: "Pod Spring Boot bị CrashLoopBackOff hoặc restart với exit code 137. Bạn điều tra thế nào?"
level: senior
access: pro
order: 450
subtopic: kubernetes
tags: [kubernetes, debugging, jvm, oom]
posts: [kubernetes-cho-backend-dev, docker-cho-spring-boot]
related: [kubernetes-requests-limits-jvm-hpa, kubernetes-readiness-liveness-probes, dockerfile-spring-boot-best-practices]
---

## Trả lời ngắn

**CrashLoopBackOff** chỉ nói container cứ chết và kubelet đang **chờ lâu dần** trước khi restart; nguyên nhân nằm ở **exit code và log lần chạy trước**. **Exit 137** là chết do SIGKILL: thường là **OOMKilled** vì RSS vượt memory limit, hoặc chưa tắt xong sau `terminationGracePeriodSeconds`. Liveness probe fail thì kubelet gửi **SIGTERM** trước: JVM tắt gọn thì exit **143**, chỉ thành 137 nếu quá grace period. Bắt đầu bằng `kubectl describe pod` và `kubectl logs --previous`.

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
- So `MaxRAMPercentage`/`-Xmx` với limit: heap tối đa **~75% limit** là hợp lý.
- Đo **ngoài heap** bằng Native Memory Tracking (`-XX:NativeMemoryTracking=summary`, `jcmd 1 VM.native_memory`): metaspace, thread stack, direct buffer (Netty), code cache.
- Memory **tăng dần theo thời gian** thì nghi leak: heap dump (`-XX:+HeapDumpOnOutOfMemoryError` ra volume), hoặc `ExitOnOutOfMemoryError` để chết sạch thay vì chạy dở dang.

## 4. Debug container không có shell?

Image distroless không có shell: `kubectl debug -it pod --image=busybox --target=app` gắn **ephemeral container** chung namespace process.

## Tóm tắt

- CrashLoopBackOff là triệu chứng; xem exit code và log `--previous`.
- 137 = SIGKILL: OOMKilled hoặc quá grace period; liveness fail gửi SIGTERM, tắt gọn là 143.
- OOMKilled là cgroup, khác OutOfMemoryError của JVM.
- Heap ~75% limit, đo ngoài heap bằng NMT.

## Câu hỏi nối tiếp

- **Khởi động chậm bị liveness giết liên tục?** Dùng **startup probe**.
- **Alert gì?** Số lần restart, và `container_memory_working_set_bytes` so với limit.
- **Bẫy:** "Tăng memory limit là xong." Nếu là leak thì chỉ kéo dài thời gian trước lần chết tiếp theo.

::::deep[Vì sao heap 75% limit chứ không 100%]
RSS của JVM = heap + metaspace + thread stack (mỗi platform thread ~1 MB) + code cache + direct buffer + bộ nhớ của GC và JIT. Đặt heap bằng 100% limit thì phần ngoài heap đẩy RSS vượt limit và cgroup giết process dù heap còn trống. 75% là điểm khởi đầu; service dùng nhiều thread hoặc Netty direct buffer có thể cần thấp hơn, hãy đo bằng NMT rồi chỉnh.
::::
