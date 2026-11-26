---
title: "Vì sao RSS của JVM lớn hơn -Xmx? Tính memory limit cho service Java trên Kubernetes thế nào?"
level: senior
access: pro
order: 90
tags: [kubernetes, container, native-memory, oom]
posts: [bo-nho-ao-page-cache-va-jvm]
related: [jvm-runtime-memory-areas, virtual-memory-page-cache-linux, g1-vs-zgc-gc-tuning]
---

## Trả lời ngắn

`-Xmx` chỉ giới hạn heap. RSS của process còn gồm metaspace, code cache, stack của mọi thread, cấu trúc nội bộ của GC (remembered set, mark bitmap), direct buffer, thư viện native và phần dư của malloc. Một service heap 1 GB thường có RSS 1,4–1,8 GB. Phân biệt hai loại lỗi: `OutOfMemoryError` do JVM ném khi một vùng nhớ JVM quản lý bị cạn, app còn sống và có stack trace; `OOMKilled` là kernel (cgroup) giết process bằng SIGKILL khi tổng RSS vượt memory limit của container, không có log Java nào, pod restart với exit code 137.

## Giải thích sâu

### Ước tính bộ nhớ
| Thành phần | Ví dụ |
|---|---|
| Heap (`-Xmx`) | 1.500 MB |
| Metaspace + code cache | 150 + 50 MB |
| Thread stack (200 thread × ~1 MB, thực tế ít hơn) | ~100 MB |
| GC overhead (G1 ~5–10% heap) | 100 MB |
| Direct/Netty buffer, native lib | 100 MB |
| **Tổng RSS** | **~2.000 MB** → limit 2,2–2,5 GiB |

```text
-XX:MaxRAMPercentage=70 -XX:MaxMetaspaceSize=256m -XX:MaxDirectMemorySize=256m
-XX:NativeMemoryTracking=summary   # kiểm tra: jcmd <pid> VM.native_memory summary
```

### Quy trình
1. Dùng `MaxRAMPercentage` 60–75% thay cho `-Xmx` cứng, để heap theo limit của container (JVM đã container-aware từ Java 10/8u191).
2. Đặt `requests` = `limits` cho memory để tránh bị evict và hành vi khó đoán.
3. Chạy load test, đo RSS ổn định bằng NMT và `container_memory_working_set_bytes`, chừa 10–20% headroom.
4. Giới hạn những vùng không có giới hạn mặc định: metaspace, direct memory, số thread.

Nếu pod OOMKilled mà heap không đầy: nghi native leak (glibc malloc arena, đặt `MALLOC_ARENA_MAX=2`), thread tăng không giới hạn, hoặc direct buffer.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ghi điểm: page cache của file mà container đọc/ghi cũng tính vào cgroup, nhưng là phần thu hồi được.
- Nối tiếp: "CPU limit ảnh hưởng JVM ra sao?" → JVM tính số GC thread, JIT thread, `availableProcessors()` theo CPU quota; limit quá thấp gây throttling và GC chậm.
- Không cho pod Java dùng swap: GC chạm toàn bộ heap, trang bị swap ra đĩa làm pause tăng vọt.
- **Hiểu lầm thường gặp:** đặt `-Xmx` bằng memory limit. Khi đó chắc chắn sẽ OOMKilled vì phần non-heap không còn chỗ.
