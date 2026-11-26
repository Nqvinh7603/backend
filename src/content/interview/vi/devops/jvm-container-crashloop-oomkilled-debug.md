---
title: "Pod Spring Boot bị CrashLoopBackOff hoặc restart với exit code 137. Bạn điều tra thế nào?"
level: senior
access: pro
order: 200
tags: [kubernetes, debugging, jvm, oom]
posts: [kubernetes-cho-backend-dev, docker-cho-spring-boot]
related: [kubernetes-requests-limits-jvm-hpa, kubernetes-readiness-liveness-probes, dockerfile-spring-boot-best-practices]
---

## Trả lời ngắn

CrashLoopBackOff chỉ nói container cứ chết và kubelet đang chờ lâu dần trước khi restart; nguyên nhân nằm ở exit code và log lần chạy trước. Exit 137 là chết do SIGKILL: thường là OOMKilled vì RSS vượt memory limit, hoặc bị giết sau grace period, hoặc liveness probe fail. Bắt đầu bằng `kubectl describe pod` (Last State, Reason, Events) và `kubectl logs --previous`.

## Giải thích sâu

### Quy trình

```bash
kubectl describe pod order-7d9f   # Last State: Terminated, Reason: OOMKilled, Exit Code: 137
kubectl logs order-7d9f --previous
kubectl get events --sort-by=.lastTimestamp
```

| Dấu hiệu | Nguyên nhân hay gặp |
|---|---|
| Exit 1, log có stack trace | Lỗi cấu hình, thiếu biến môi trường/Secret, không kết nối được DB |
| Exit 137, `OOMKilled` | RSS vượt limit (heap + ngoài heap) |
| Exit 137, không OOMKilled, event `Liveness probe failed` | Probe quá gắt, khởi động chậm, GC pause dài |
| Exit 143 | Nhận SIGTERM, tắt bình thường |
| Log trống | Sai `ENTRYPOINT`, sai kiến trúc image (arm64/amd64), thiếu quyền |

### OOMKilled mà log không có lỗi

Kernel giết process từ ngoài nên JVM không kịp ghi gì; đây khác với `java.lang.OutOfMemoryError` (heap đầy, có log). Kiểm tra:

- So `MaxRAMPercentage`/`-Xmx` với limit; heap tối đa 75% limit là hợp lý.
- Đo phần ngoài heap bằng Native Memory Tracking (`-XX:NativeMemoryTracking=summary`, `jcmd 1 VM.native_memory`): metaspace, thread stack, direct buffer (Netty), code cache.
- Memory tăng dần theo thời gian thì nghi leak; lấy heap dump (`-XX:+HeapDumpOnOutOfMemoryError` ra volume) hoặc dùng `ExitOnOutOfMemoryError` để chết sạch thay vì chạy dở dang.

### Debug container không có shell

Image distroless không có shell: dùng `kubectl debug -it pod --image=busybox --target=app` để gắn ephemeral container chung namespace process.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý ghi điểm: phân biệt rõ OOMKilled (cgroup, exit 137) và `OutOfMemoryError` (JVM, có stack trace).
- Startup probe giải quyết vòng lặp "khởi động chậm bị liveness giết".
- Đặt alert theo số lần restart và theo `container_memory_working_set_bytes` so với limit.
- **Hiểu lầm thường gặp:** tăng memory limit là xong; nếu là leak thì chỉ kéo dài thời gian trước lần chết tiếp theo.
