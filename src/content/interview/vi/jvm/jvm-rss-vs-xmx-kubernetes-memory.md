---
title: "Vì sao RSS của JVM lớn hơn -Xmx? Tính memory limit cho service Java trên Kubernetes thế nào?"
level: senior
access: pro
order: 330
subtopic: production-troubleshooting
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
---

## Trả lời ngắn

**`-Xmx` chỉ giới hạn heap**; RSS còn gồm **metaspace, code cache, stack mọi thread, cấu trúc của GC, direct buffer, thư viện native**, nên heap 1 GB thường có RSS **1,4–1,8 GB**. RSS vượt limit container thì kernel **giết bằng SIGKILL**: **`OOMKilled`**, exit code **137**.

```mermaid
flowchart TD
  H["Heap 60–75%<br/>MaxRAMPercentage"] --> N["+ metaspace, stack,<br/>GC, direct buffer"]
  N --> R["RSS thật<br/>đo bằng NMT"]
  R -->|"vượt limit"| K["Kernel SIGKILL<br/>OOMKilled, exit 137"]
  R -->|"+ 10–20% headroom"| L["Memory limit<br/>requests = limits"]
```

**3 ý phải nói:**

1. **RSS = heap + rất nhiều thứ ngoài heap**; heap 1 GB thường RSS **1,4–1,8 GB**.
2. **`OOMKilled`** là kernel giết, **exit 137**, không log Java; khác **`OutOfMemoryError`** do JVM báo, app còn sống.
3. **`MaxRAMPercentage` 60–75%**, **`requests` = `limits`**, chừa headroom; giới hạn metaspace, direct memory, số thread; đo bằng **NMT**.

## 1. RSS gồm những gì?

| Thành phần | Ví dụ |
|---|---|
| Heap (`-Xmx`) | 1.500 MB |
| Metaspace + code cache | 150 + 50 MB |
| Thread stack (200 thread × ~1 MB, thực tế ít hơn) | ~100 MB |
| GC overhead (G1 ~5–10% heap: remembered set, mark bitmap) | 100 MB |
| Direct/Netty buffer, native lib, phần dư của malloc | 100 MB |
| **Tổng RSS** | **~2.000 MB** → limit 2,2–2,5 GiB |

## 2. `OutOfMemoryError` khác `OOMKilled` thế nào?

| Tiêu chí | `OutOfMemoryError` | `OOMKilled` |
|---|---|---|
| Ai gây | JVM | kernel (cgroup) |
| Khi nào | một vùng JVM quản lý bị cạn | tổng RSS vượt memory limit |
| Dấu vết | stack trace, app còn sống | không log Java, pod restart, exit 137 |

## 3. Tính memory limit theo quy trình nào?

1. **`MaxRAMPercentage` 60–75%** thay `-Xmx` cứng, để heap theo limit container (JVM container-aware từ Java 10/8u191).
2. **`requests` = `limits`** cho memory: tránh bị evict và hành vi khó đoán.
3. **Load test**, đo RSS ổn định bằng NMT và `container_memory_working_set_bytes`, chừa **10–20% headroom**.
4. **Giới hạn vùng không có giới hạn mặc định**: metaspace, direct memory, số thread.

```text
-XX:MaxRAMPercentage=70 -XX:MaxMetaspaceSize=256m -XX:MaxDirectMemorySize=256m
-XX:NativeMemoryTracking=summary   # kiểm tra: jcmd <pid> VM.native_memory summary
```

## 4. OOMKilled mà heap không đầy thì nghi gì?

- **Native leak**: glibc malloc arena; thử `MALLOC_ARENA_MAX=2`.
- **Thread tăng không giới hạn**.
- **Direct buffer** không giới hạn.

## Câu hỏi nối tiếp

- **Page cache có tính vào cgroup không?** Có, page cache của file container đọc/ghi được tính, nhưng là phần thu hồi được.
- **CPU limit ảnh hưởng JVM ra sao?** Số GC thread, JIT thread, `availableProcessors()` tính theo CPU quota; limit quá thấp gây throttling, GC chậm.
- **Cho pod Java dùng swap được không?** Không: GC chạm toàn heap, trang bị swap ra đĩa làm pause tăng vọt.
- **Bẫy:** "Đặt `-Xmx` bằng memory limit." Chắc chắn OOMKilled vì phần non-heap không còn chỗ.
