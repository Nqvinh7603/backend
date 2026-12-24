---
title: "Virtual thread bị pinning là gì, JDK 24 sửa được phần nào, và tìm pinning trên production ra sao?"
level: senior
access: max
order: 520
subtopic: java-25-concurrency
tags: [virtual-thread, pinning, jep-491, jfr, java-25]
posts: [nang-java-21-len-25, executorservice-va-virtual-thread]
related: [java-virtual-threads, synchronized-how-it-works, scopedvalue-vs-threadlocal]
quiz:
  question: "JDK 21, 4 carrier thread, 100 virtual thread cùng chạy `synchronized (lock) { Thread.sleep(100); }` (mỗi task một lock riêng). Mất khoảng bao lâu?"
  options:
    - "Khoảng 2,5 giây: mỗi lúc chỉ 4 task chạy vì virtual thread bị ghim vào carrier"
    - "Khoảng 100 ms: virtual thread luôn nhả carrier khi ngủ"
    - "Khoảng 10 giây: `synchronized` bắt 100 task chạy tuần tự"
    - "Treo mãi: virtual thread không được dùng `synchronized`"
  answer: 0
  why: "Ở JDK 21–23, chặn trong `synchronized` ghim virtual thread vào carrier, nên chỉ 4 task chạy cùng lúc: 25 lượt × 100 ms. Mỗi task một lock nên không tuần tự hoá cả 100. JDK 24+ chạy khoảng 100 ms."
  wrong:
    - "Đúng với JDK 24 trở lên, hoặc khi ngủ ngoài `synchronized`. Ở JDK 21, ngủ trong `synchronized` thì carrier bị giữ luôn."
    - "Mỗi task một lock riêng nên không ai tranh lock với ai. Thứ giới hạn là 4 carrier, tức 4 task một lúc chứ không phải 1."
    - "Virtual thread vẫn dùng `synchronized` được. Trên JDK 21 nó chỉ bị ghim nên chậm đi, không treo."
---

## Trả lời ngắn

**Pinning**: virtual thread chặn mà **không nhả được carrier thread**. JDK 21–23 ghim khi chặn trong `synchronized`; **JDK 24 (JEP 491)** sửa phần này. Native call vẫn ghim.

```mermaid
flowchart TD
  V["Virtual thread chặn I/O"] --> Q{"Đang ở đâu?"}
  Q -->|"code Java thường"| U["Nhả carrier"]
  Q -->|"synchronized, JDK 21–23"| P["Ghim carrier"]
  Q -->|"synchronized, JDK 24+"| U
  Q -->|"native call (JNI, FFM)"| P
```

**3 ý phải nói:**

1. Carrier bằng số core, ghim vài cái là nghẽn.
2. Lên Java 25 thay vì sửa `synchronized` khắp nơi.
3. Đo bằng JFR `jdk.VirtualThreadPinned`.

## 1. Pinning tốn bao nhiêu?

Đo 100 task, 4 carrier, mỗi task `synchronized` rồi `sleep(100)`:

| JDK | Thời gian |
| --- | --- |
| 21 | 2.606 ms (mỗi lượt chỉ 4 task) |
| 25 | 116 ms |

## 2. Tìm pinning thế nào?

- **JFR**: event `jdk.VirtualThreadPinned` có stack trace, mặc định ghi khi bị ghim trên 20 ms.
- **JDK 21–23**: `-Djdk.tracePinnedThreads=full` in stack khi ghim; JDK 24 đã bỏ cờ này.
- **Triệu chứng**: CPU thấp, latency cao, thread dump nhiều virtual thread chờ mà carrier đều bận.

## Câu hỏi nối tiếp

- **Còn kẹt JDK 21 thì sửa sao?** Đổi `synchronized` bao quanh I/O sang `ReentrantLock`, hoặc nâng driver đã sửa.
- **Native call ghim thì làm gì?** Cô lập nó: giới hạn bằng `Semaphore` hoặc chạy trên pool platform thread riêng.
- **Bẫy:** "Pinning là deadlock." Không, nó chỉ giảm số việc chạy song song về bằng số carrier.
