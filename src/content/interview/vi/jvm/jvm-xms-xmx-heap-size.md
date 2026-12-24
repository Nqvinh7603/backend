---
title: "-Xms và -Xmx là gì? Không đặt thì JVM lấy heap bao nhiêu?"
level: junior
access: pro
order: 120
subtopic: jvm-internals
tags: [jvm-memory, heap, jvm-flags]
related: [jvm-runtime-memory-areas, jvm-rss-vs-xmx-kubernetes-memory, jvm-garbage-collector-basics]
quiz:
  question: "Máy có 4 GB RAM, chạy `java -jar app.jar` không có cờ nào. Heap tối đa mặc định khoảng bao nhiêu?"
  options:
    - "Không giới hạn, heap lớn dần tới hết RAM của máy"
    - "Cố định 256 MB trên mọi máy"
    - "Khoảng 1 GB, tức 1/4 RAM mà JVM thấy"
    - "Đúng 4 GB vì JVM giữ hết RAM lúc khởi động"
  answer: 2
  why: "Không có `-Xmx` thì heap tối đa mặc định là 1/4 RAM JVM thấy (trong container là memory limit). Heap không lớn quá mức này; cần hơn thì báo `OutOfMemoryError`."
  wrong:
    - "Heap luôn có trần, kể cả khi không đặt `-Xmx`; chạm trần là `OutOfMemoryError` chứ không ăn hết RAM."
    - "Trần mặc định tính theo RAM mà JVM thấy, nên máy khác nhau thì trần khác nhau."
    - "JVM không giữ hết RAM lúc khởi động; heap bắt đầu nhỏ, lớn dần và chỉ tới trần 1/4 RAM."
---

## Trả lời ngắn

**`-Xms`** là heap **lúc khởi động**, **`-Xmx`** là heap **tối đa**. Không đặt thì trần heap mặc định là **1/4 RAM** JVM thấy (trong container là memory limit).

| Cờ | Nghĩa | Mặc định |
|---|---|---|
| `-Xms` | heap lúc khởi động | 1/64 RAM |
| `-Xmx` | heap tối đa | 1/4 RAM |
| `-Xss` | stack mỗi thread | 1 MB (Linux 64-bit) |
| `-XX:MaxRAMPercentage` | trần heap theo % RAM | 25 |

**3 ý phải nói:**

1. Xms là lúc đầu, Xmx là trần heap.
2. Không đặt: trần bằng 1/4 RAM.
3. Process luôn lớn hơn Xmx.

## 1. Đặt thế nào?

Giống thuê kho: `-Xms` là diện tích thuê ngay, `-Xmx` là diện tích tối đa chủ kho cho nới ra.

```bash
java -Xms512m -Xmx512m -jar app.jar        # heap cố định 512 MB
java -XX:MaxRAMPercentage=75 -jar app.jar  # container: trần heap = 75% memory limit
```

## 2. Có nên đặt Xms bằng Xmx?

- **Server chạy riêng một service**: thường đặt bằng nhau, heap không phải nới ra thu vào khi tải đổi.
- **Máy dev chạy nhiều thứ**: để Xms nhỏ cho đỡ chiếm RAM.
- Cần heap nhiều hơn Xmx: `OutOfMemoryError: Java heap space`.

## 3. Đặt Xmx bằng toàn bộ RAM được không?

- Không. Ngoài heap, JVM còn dùng metaspace, stack mỗi thread, code cache, buffer native.
- Trong container, process vượt memory limit bị kill (OOMKilled), không kịp báo lỗi Java.
- Mốc an toàn: heap khoảng 50–75% RAM hoặc limit.

## Câu hỏi nối tiếp

- **Xem JVM đang dùng giá trị nào?** `java -XX:+PrintFlagsFinal -version | grep MaxHeapSize`, hoặc `jcmd <pid> VM.flags` với app đang chạy.
- **Hết heap thì tăng Xmx luôn?** Chỉ khi chắc không phải rò rỉ bộ nhớ; rò rỉ thì tăng chỉ hoãn lỗi.
- **Bẫy:** "Xmx 2 GB thì process chiếm tối đa 2 GB." Process luôn lớn hơn, xem [Vì sao RSS của JVM lớn hơn -Xmx?](https://steelreed.com/interview/jvm/jvm-rss-vs-xmx-kubernetes-memory/).
