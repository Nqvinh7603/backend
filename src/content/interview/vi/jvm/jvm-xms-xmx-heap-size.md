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
    - "Heap luôn có trần, kể cả khi không đặt `-Xmx`; chạm trần là `OutOfMemoryError` chứ không chiếm hết RAM."
    - "Trần mặc định tính theo RAM mà JVM thấy, nên máy khác nhau thì trần khác nhau."
    - "JVM không giữ hết RAM lúc khởi động; heap bắt đầu nhỏ, lớn dần và chỉ tới trần 1/4 RAM."
---

## Trả lời ngắn

`-Xms` là heap lúc khởi động, `-Xmx` là trần heap. Không đặt thì trần bằng 1/4 RAM mà JVM thấy; trong container, RAM đó là memory limit.

| Cờ | Nghĩa | Mặc định |
|---|---|---|
| `-Xms` | heap lúc khởi động | 1/64 RAM |
| `-Xmx` | heap tối đa | 1/4 RAM |
| `-Xss` | stack mỗi thread | 1 MB (Linux x64) |
| `-XX:MaxRAMPercentage` | trần heap theo % RAM | 25 |

**3 ý phải nói:**

1. Xms là lúc đầu, Xmx là trần heap.
2. Không đặt: trần bằng 1/4 RAM.
3. Process luôn lớn hơn Xmx.

## 1. Đặt trần heap cho app trong container

Chạy `java -jar app.jar` không đặt cờ trong container 1 GB, heap tối đa chỉ là 256 MB (1/4 RAM). App có thể báo `OutOfMemoryError: Java heap space` trong khi container còn dư RAM. Khai trần bằng một trong hai cách:

```bash
java -Xms512m -Xmx512m -jar app.jar        # heap cố định 512 MB
java -XX:MaxRAMPercentage=75 -jar app.jar  # container: trần heap = 75% memory limit
```

Với container nên chọn cách thứ hai, vì sau này nâng limit thì heap tự lớn theo.

## 2. Chừa RAM cho phần ngoài heap

JVM còn cần chỗ cho metaspace, stack của từng thread, code cache và buffer native. Đặt Xmx bằng cả limit thì tổng sẽ vượt limit và kernel kill process. Kubernetes ghi `OOMKilled`, còn log Java không có dòng lỗi nào.

Bắt đầu với heap khoảng 50–75% limit. App nhiều thread hoặc dùng nhiều buffer native thì nghiêng về 50%.

## 3. Khi nào đặt Xms bằng Xmx

Server chỉ chạy một service thì nên đặt bằng nhau, heap khỏi nới ra co vào theo tải. Máy dev chạy nhiều thứ thì để Xms nhỏ cho đỡ chiếm RAM.

## Câu hỏi nối tiếp

- **Xem JVM đang dùng giá trị nào?** `jcmd <pid> VM.flags` với app đang chạy; `java -XX:+PrintFlagsFinal -version | grep MaxHeapSize` để xem mặc định.
- **Hết heap thì tăng Xmx luôn?** Chỉ khi chắc không có rò rỉ bộ nhớ. Có rò rỉ thì tăng chỉ hoãn lỗi.
- **Bẫy:** Đặt Xmx 2 GB rồi cấp container đúng 2 GB thì sớm muộn cũng bị kill, vì process luôn lớn hơn heap. Xem [Vì sao RSS của JVM lớn hơn -Xmx?](https://steelreed.com/interview/jvm/jvm-rss-vs-xmx-kubernetes-memory/).
