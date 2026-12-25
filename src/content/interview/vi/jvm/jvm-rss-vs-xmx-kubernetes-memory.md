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

**`-Xmx` chỉ giới hạn heap**; bộ nhớ thật (RSS) còn gồm metaspace, stack, phần của GC. Heap 1 GB thường dùng **1,4–1,8 GB**. Vượt limit là **OOMKilled**, exit **137**.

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

## 1. RSS gồm những gì?

Giống thuê kho: diện tích chứa hàng (heap) chưa phải tất cả, còn lối đi, bàn làm việc, tủ đồ.

| Thành phần | Ví dụ |
|---|---|
| Heap (`-Xmx`) | 1.500 MB |
| Metaspace + code đã JIT | 200 MB |
| Stack của 200 thread | ~100 MB |
| Phần của GC, buffer ngoài heap | ~200 MB |
| **Tổng** | **~2.000 MB** → limit 2,2–2,5 GiB |

## 2. `OutOfMemoryError` khác `OOMKilled` ra sao?

| | `OutOfMemoryError` | `OOMKilled` |
|---|---|---|
| Ai gây | JVM | kernel |
| Khi nào | một vùng JVM cạn | tổng RSS vượt limit |
| Dấu vết | stack trace | không log, pod restart, exit 137 |

## 3. Đặt limit thế nào?

```text
-XX:MaxRAMPercentage=70          # heap = 70% limit container
-XX:MaxMetaspaceSize=256m -XX:MaxDirectMemorySize=256m
-XX:NativeMemoryTracking=summary # xem: jcmd <pid> VM.native_memory summary
```

Đặt `requests` bằng `limits` cho memory, load test rồi chừa thêm 10–20%.

## Câu hỏi nối tiếp

- **OOMKilled mà heap không đầy?** Nghi số thread tăng mãi, buffer ngoài heap, hoặc malloc của glibc (thử `MALLOC_ARENA_MAX=2`).
- **Cho pod Java dùng swap được không?** Không; GC chạm cả heap, phần bị swap làm pause tăng vọt.
- **Bẫy:** "Đặt `-Xmx` bằng memory limit." Chắc chắn OOMKilled vì phần ngoài heap không còn chỗ.
