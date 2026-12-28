---
title: "Vì sao RSS của JVM lớn hơn -Xmx? Tính memory limit cho service Java trên Kubernetes thế nào?"
level: senior
access: max
order: 360
subtopic: production-troubleshooting
tier: extended
tags: [kubernetes, container, native-memory, oom]
posts: [bo-nho-ao-page-cache-va-jvm]
related: [jvm-runtime-memory-areas, virtual-memory-page-cache-linux, g1-vs-zgc-gc-tuning]
quiz:
  question: "Pod có limit 1 GiB, chạy `-Xmx1g`, bị `OOMKilled` (exit 137) mà log không có `OutOfMemoryError`. Vì sao?"
  options:
    - "Heap đầy nên JVM tự thoát với exit code 137, không kịp log"
    - "Kubernetes giết pod vì CPU bị throttle quá lâu"
    - "GC log ghi đầy disk nên container bị dừng"
    - "Ngoài heap còn metaspace, stack, direct buffer: RSS vượt limit"
  answer: 3
  why: "`-Xmx` chỉ giới hạn heap; phần ngoài heap đẩy RSS vượt limit và kernel giết process, nên không có log Java. Đặt heap 60–75% limit (`MaxRAMPercentage`) để chừa headroom."
  wrong:
    - "Heap đầy thì JVM ném `OutOfMemoryError` và có log; exit 137 là bị kernel giết bằng `SIGKILL`."
    - "CPU bị throttle chỉ làm app chậm đi, không giết pod; `OOMKilled` là do bộ nhớ vượt limit."
    - "Đầy disk thì pod bị evict với lý do khác, không phải `OOMKilled` với exit 137."
---

## Trả lời ngắn

`-Xmx` chỉ giới hạn heap. Bộ nhớ thật (RSS) còn có metaspace, stack và phần của GC, nên heap 1 GB thường dùng 1,4–1,8 GB. Vượt limit thì container bị OOMKilled, exit 137.

```mermaid
flowchart TD
  H["Heap 60–75%<br/>MaxRAMPercentage"] --> N["+ metaspace, stack,<br/>GC, direct buffer"]
  N --> R["RSS thật<br/>đo bằng NMT"]
  R -->|"vượt limit"| K["Kernel SIGKILL<br/>OOMKilled, exit 137"]
  R -->|"+ 10–20% headroom"| L["Memory limit<br/>requests = limits"]
```

**3 ý phải nói:**

1. RSS = heap + nhiều thứ ngoài heap.
2. OOMKilled do kernel, không có log Java.
3. Heap 60–75% limit.

## 1. RSS của một service chạy `-Xmx1500m`

`kubectl top pod` báo khoảng 2.000 MB trong khi heap chỉ được phép tới 1.500 MB. Phần chênh là bộ nhớ JVM dùng ngoài heap:

| Thành phần | Ví dụ |
|---|---|
| Heap (`-Xmx`) | 1.500 MB |
| Metaspace + code đã JIT | 200 MB |
| Stack của 200 thread | ~100 MB |
| Phần của GC, buffer ngoài heap | ~200 MB |
| Tổng | ~2.000 MB |

Service này nên có limit khoảng 2,2–2,5 GiB.

## 2. `OutOfMemoryError` do JVM ném, `OOMKilled` do kernel

Khi heap hay metaspace cạn, JVM ném `OutOfMemoryError` và bạn có stack trace để đọc. Khi tổng bộ nhớ của container vượt limit, kernel gửi `SIGKILL`. JVM dừng ngay, không kịp ghi log. Lúc đó phải xem `kubectl describe pod`: lý do `OOMKilled`, exit code 137 (128 + 9).

## 3. Đặt heap theo phần trăm memory limit

```text
-XX:MaxRAMPercentage=70          # heap = 70% limit container
-XX:MaxMetaspaceSize=256m -XX:MaxDirectMemorySize=256m
-XX:NativeMemoryTracking=summary # xem: jcmd <pid> VM.native_memory summary
```

Chạy load test, đọc số từ Native Memory Tracking rồi chừa thêm 10–20%. Đặt memory `requests` bằng `limits` để node luôn dành đủ chỗ cho pod.

## Câu hỏi nối tiếp

- **OOMKilled mà heap không đầy thì xem gì?** Số thread tăng mãi, buffer ngoài heap, hoặc malloc của glibc (thử `MALLOC_ARENA_MAX=2`).
- **Cho pod Java dùng swap được không?** Không nên. GC phải duyệt heap, gặp phần đã bị swap thì pause tăng vọt.
- **Bẫy:** Đặt `-Xmx` bằng memory limit thì phần ngoài heap không còn chỗ. Pod chạy ổn lúc đầu rồi bị OOMKilled khi heap lớn dần.
